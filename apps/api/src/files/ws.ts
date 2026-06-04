import { createBunWebSocket } from "hono/bun";
import type { Hono } from "hono";
import type { WSContext } from "hono/ws";
import { and, eq } from "drizzle-orm";
import { db } from "../db/client";
import { projects } from "../db/schema";
import { verifyAccess, verifySseToken } from "../auth/jwt";
import {
  FileService,
  FileSystemError,
  PathNotFoundError,
  PathNotSafeError,
  FileTooLargeError,
} from "./service";

// Port of apps/files/consumers.py — the file-operations WebSocket.
// Protocol:
//   client → {type, request_id, data}
//   server → {type: "<type>_response", request_id, success:true, data}
//   error  → {type: "error", request_id, success:false, error:{type,message}}
//   push   → {type: "file_changed", data}   (sent by agents via broadcastFileChanged)

const { upgradeWebSocket, websocket } = createBunWebSocket();
export { websocket };

const WS_CLOSE_RATE_LIMITED = 4029;
const HANDLER_TIMEOUT_MS = 30_000;

const OPERATION_LIMITS: Record<string, number> = {
  write_file: 30,
  delete: 20,
  create: 30,
  rename: 20,
  list_files: 120,
  read_file: 120,
};

// Token-bucket rate limiter (port of consumers.RateLimiter).
class RateLimiter {
  private tokens: number;
  private lastRefill: number;
  constructor(
    private rate = 100,
    private period = 60.0,
  ) {
    this.tokens = rate;
    this.lastRefill = performance.now() / 1000;
  }
  acquire(): boolean {
    const now = performance.now() / 1000;
    this.tokens = Math.min(
      this.rate,
      this.tokens + (now - this.lastRefill) * (this.rate / this.period),
    );
    this.lastRefill = now;
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return true;
    }
    return false;
  }
  timeUntilAvailable(): number {
    if (this.tokens >= 1) return 0;
    return ((1 - this.tokens) * this.period) / this.rate;
  }
}

// In-process connection registry (replaces Django's channel-layer group).
const rooms = new Map<string, Set<WSContext>>();

/** Push a file_changed event to every client watching a project. */
export function broadcastFileChanged(projectId: string, data: unknown): void {
  const room = rooms.get(projectId);
  if (!room) return;
  const frame = JSON.stringify({ type: "file_changed", data });
  for (const ws of room) {
    try {
      ws.send(frame);
    } catch {
      /* connection closing */
    }
  }
}

function parseToken(protocolHeader: string | undefined): string | null {
  if (!protocolHeader) return null;
  const parts = protocolHeader.split(",").map((p) => p.trim());
  if (parts.length >= 2 && parts[0] === "access_token") return parts[1]!;
  return null;
}

async function authenticate(token: string): Promise<string | null> {
  // Accept a normal access token OR an SSE token (matches the WS middleware).
  try {
    return (await verifyAccess(token)).user_id;
  } catch {
    /* try sse */
  }
  try {
    return (await verifySseToken(token)).user_id;
  } catch {
    return null;
  }
}

export function registerFileWs(app: Hono): void {
  app.get(
    "/ws/files/:project_id/",
    upgradeWebSocket(async (c) => {
      const projectId = c.req.param("project_id") ?? "";
      const token = parseToken(c.req.header("Sec-WebSocket-Protocol"));
      const userId = token ? await authenticate(token) : null;

      // Verify the (active) user owns this project.
      let authorized = false;
      if (userId) {
        const project = await db.query.projects.findFirst({
          where: and(eq(projects.id, projectId), eq(projects.user_id, userId)),
        });
        authorized = !!project;
      }

      if (!userId) {
        return { onOpen: (_e, ws) => ws.close(4001, "Unauthorized") };
      }
      if (!authorized) {
        return { onOpen: (_e, ws) => ws.close(4003, "Forbidden") };
      }

      const fileService = new FileService(projectId);
      const globalLimiter = new RateLimiter(100, 60);
      const opLimiters = new Map<string, RateLimiter>();
      let rateLimitWarnings = 0;
      const maxWarnings = 10;

      const send = (ws: WSContext, obj: unknown) => ws.send(JSON.stringify(obj));
      const sendError = (
        ws: WSContext,
        requestId: string,
        message: string,
        errorType = "error",
      ) =>
        send(ws, {
          type: "error",
          request_id: requestId,
          success: false,
          error: { type: errorType, message },
        });

      function checkRateLimits(
        ws: WSContext,
        msgType: string,
        requestId: string,
      ): boolean {
        if (!globalLimiter.acquire()) {
          rateLimitWarnings++;
          const retryAfter = globalLimiter.timeUntilAvailable();
          if (rateLimitWarnings <= 3) {
            send(ws, {
              type: "error",
              request_id: requestId,
              success: false,
              error: {
                type: "rate_limited",
                message: "Too many requests. Please slow down.",
                retry_after: Math.round(retryAfter * 10) / 10,
              },
            });
          }
          if (rateLimitWarnings >= maxWarnings) ws.close(WS_CLOSE_RATE_LIMITED);
          return false;
        }
        const limit = OPERATION_LIMITS[msgType];
        if (limit !== undefined) {
          let lim = opLimiters.get(msgType);
          if (!lim) {
            lim = new RateLimiter(limit, 60);
            opLimiters.set(msgType, lim);
          }
          if (!lim.acquire()) {
            send(ws, {
              type: "error",
              request_id: requestId,
              success: false,
              error: {
                type: "rate_limited",
                operation: msgType,
                message: `Rate limit exceeded for ${msgType}. Please slow down.`,
                retry_after: Math.round(lim.timeUntilAvailable() * 10) / 10,
              },
            });
            return false;
          }
        }
        if (rateLimitWarnings > 0) rateLimitWarnings = Math.max(0, rateLimitWarnings - 1);
        return true;
      }

      async function dispatch(msgType: string, data: Record<string, unknown>) {
        switch (msgType) {
          case "list_files":
            return fileService.listFiles(
              (data.path as string) ?? "/",
              (data.depth as number) ?? 10,
              (data.include_hidden as boolean) ?? false,
            );
          case "read_file":
            if (!data.path) throw new FileSystemError("'path' is required");
            return fileService.readFile(data.path as string);
          case "write_file":
            if (!data.path) throw new FileSystemError("'path' is required");
            if (data.content == null) throw new FileSystemError("'content' is required");
            return fileService.writeFile(data.path as string, data.content as string);
          case "create":
            if (!data.path) throw new FileSystemError("'path' is required");
            return fileService.createItem(
              data.path as string,
              (data.type as "file" | "directory") ?? "file",
            );
          case "delete":
            if (!data.path) throw new FileSystemError("'path' is required");
            return fileService.deleteItem(data.path as string);
          case "rename":
            if (!data.old_path) throw new FileSystemError("'old_path' is required");
            if (!data.new_path) throw new FileSystemError("'new_path' is required");
            return fileService.renameItem(
              data.old_path as string,
              data.new_path as string,
            );
          default:
            return undefined;
        }
      }

      return {
        onOpen(_evt, ws) {
          let room = rooms.get(projectId);
          if (!room) {
            room = new Set();
            rooms.set(projectId, room);
          }
          room.add(ws);
        },
        async onMessage(evt, ws) {
          let content: { type?: string; request_id?: string; data?: unknown };
          try {
            content = JSON.parse(String(evt.data));
          } catch {
            return;
          }
          const msgType = content.type ?? "";
          const requestId = content.request_id ?? crypto.randomUUID();
          const data = (content.data ?? {}) as Record<string, unknown>;

          if (!checkRateLimits(ws, msgType, requestId)) return;

          if (!(msgType in OPERATION_LIMITS)) {
            sendError(ws, requestId, `Unknown message type: ${msgType}`);
            return;
          }

          try {
            const result = await Promise.race([
              dispatch(msgType, data),
              new Promise((_, reject) =>
                setTimeout(() => reject(new TimeoutError()), HANDLER_TIMEOUT_MS),
              ),
            ]);
            send(ws, {
              type: `${msgType}_response`,
              request_id: requestId,
              success: true,
              data: result,
            });
          } catch (e) {
            if (e instanceof TimeoutError) {
              sendError(
                ws,
                requestId,
                `Operation timed out after ${HANDLER_TIMEOUT_MS / 1000} seconds`,
                "timeout",
              );
            } else if (
              e instanceof PathNotFoundError ||
              e instanceof PathNotSafeError ||
              e instanceof FileTooLargeError ||
              e instanceof FileSystemError
            ) {
              sendError(ws, requestId, e.message, e.errorType);
            } else {
              sendError(ws, requestId, `Internal error: ${(e as Error).message}`);
            }
          }
        },
        onClose(_evt, ws) {
          const room = rooms.get(projectId);
          if (room) {
            room.delete(ws);
            if (room.size === 0) rooms.delete(projectId);
          }
        },
      };
    }),
  );
}

class TimeoutError extends Error {}

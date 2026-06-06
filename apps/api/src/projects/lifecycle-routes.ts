import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { eq } from "drizzle-orm";
import { createSandbox } from "@deverse/sandbox";
import { db } from "../db/client";
import { projects } from "../db/schema";
import { env } from "../config/env";
import { requireAuth, type AuthVariables } from "../auth/middleware";
import { getOwnedProject, notFound } from "./owner";
import { dispatchWorkspaceBuild } from "./workspace-pipeline";

// Workspace lifecycle actions — port of ProjectViewSet.recreate / restart_frontend
// / wake + the container-logs SSE, mapped onto the SubprocessSandbox (no Podman).
export const lifecycleRoutes = new Hono<{ Variables: AuthVariables }>();
lifecycleRoutes.use("/:id/recreate/", requireAuth);
lifecycleRoutes.use("/:id/restart-frontend/", requireAuth);
lifecycleRoutes.use("/:id/wake/", requireAuth);
// NOTE: /logs/ authenticates via cookie (EventSource withCredentials) in the
// handler-level requireAuth below — same as the other routes.
lifecycleRoutes.use("/:id/logs/", requireAuth);

const sandbox = createSandbox(env.SANDBOX_DRIVER);

// POST /api/projects/:id/recreate/ — tear down + rebuild (failed/stopped only).
lifecycleRoutes.post("/:id/recreate/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  if (!["failed", "stopped"].includes(project.status)) {
    return c.json(
      {
        error: `Cannot recreate project in status: ${project.status}. Only failed or stopped projects can be recreated.`,
      },
      400,
    );
  }
  // Background: teardown the old workspace, then run the full create pipeline (9a).
  void (async () => {
    await sandbox.teardown(project.id).catch(() => {});
    dispatchWorkspaceBuild(project.id, c.get("user").id);
  })();
  return c.json({
    id: project.id,
    status: project.status,
    message: "Workspace recreation initiated. Setup is running in the background.",
  });
});

// POST /api/projects/:id/restart-frontend/ — restart the web artifact(s) (ready only).
const RESTART_DEBOUNCE_MS = 5000;
const restartLast = new Map<string, number>();

lifecycleRoutes.post("/:id/restart-frontend/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  if (project.status !== "ready") {
    return c.json({ error: `Project is not ready. Current status: ${project.status}` }, 400);
  }
  const now = Date.now();
  if (now - (restartLast.get(project.id) ?? 0) < RESTART_DEBOUNCE_MS) {
    return c.json({ message: "Restart already in progress" });
  }
  restartLast.set(project.id, now);

  try {
    const { restarted } = await sandbox.restartArtifact(project.id);
    return c.json({ message: "Frontend server is restarting", restarted });
  } catch (err) {
    return c.json(
      { error: `Failed to restart frontend server: ${err instanceof Error ? err.message : String(err)}` },
      500,
    );
  }
});

// POST /api/projects/:id/wake/ — idempotent ensure-running (stopped/failed/ready).
// No agent (skip): wake only restarts the workspace, never re-runs the build.
lifecycleRoutes.post("/:id/wake/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  if (!["stopped", "failed", "ready"].includes(project.status)) {
    return c.json({ error: `Project cannot be woken from status: ${project.status}` }, 400);
  }
  await db
    .update(projects)
    .set({ status: "starting_services", progress: 0, current_step: "Waking up…", error_message: "" })
    .where(eq(projects.id, project.id));

  void (async () => {
    try {
      // Skip the real clone under the offline smoke suite.
      if (env.NODE_ENV !== "test") await sandbox.createWorkspace(project.id); // idempotent
      await db
        .update(projects)
        .set({ status: "ready", progress: 100, current_step: "Ready" })
        .where(eq(projects.id, project.id));
    } catch (err) {
      await db
        .update(projects)
        .set({ status: "failed", error_message: err instanceof Error ? err.message : String(err) })
        .where(eq(projects.id, project.id))
        .catch(() => {});
    }
  })();

  return c.json({
    id: project.id,
    status: "starting_services",
    message: "Project is waking up. The workspace is being restarted.",
  });
});

// GET /api/projects/:id/logs/?target=backend|frontend&tail=100 — SSE log tail.
// Frames: event:connected then `data: {"line": "..."}` per line (LogViewer contract).
lifecycleRoutes.get("/:id/logs/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);

  const target = (c.req.query("target") ?? "backend") as "backend" | "frontend";
  if (!["backend", "frontend"].includes(target)) {
    return c.json({ error: 'target must be "backend" or "frontend"' }, 400);
  }
  const tail = Math.min(Number(c.req.query("tail")) || 100, 500);
  const logPath = await sandbox.logFilePath(project.id, target);

  return streamSSE(c, async (stream) => {
    await stream.writeSSE({ event: "connected", data: "{}" });

    if (!logPath) {
      await stream.writeSSE({ data: JSON.stringify({ line: `No ${target} logs yet.` }) });
      while (!stream.aborted && !stream.closed) {
        await stream.sleep(5000);
        await stream.writeSSE({ event: "ping", data: "{}" });
      }
      return;
    }

    // Initial tail.
    let offset = 0;
    try {
      const text = await Bun.file(logPath).text();
      const lines = text.split("\n");
      for (const line of lines.slice(-tail)) {
        if (line) await stream.writeSSE({ data: JSON.stringify({ line }) });
      }
      offset = Bun.file(logPath).size;
    } catch {
      /* file vanished — fall through to follow loop */
    }

    // Follow appended bytes.
    let sinceHeartbeat = 0;
    while (!stream.aborted && !stream.closed) {
      await stream.sleep(1000);
      try {
        const size = Bun.file(logPath).size;
        if (size > offset) {
          const chunk = await Bun.file(logPath).slice(offset, size).text();
          offset = size;
          for (const line of chunk.split("\n")) {
            if (line) await stream.writeSSE({ data: JSON.stringify({ line }) });
          }
          sinceHeartbeat = 0;
        } else if (++sinceHeartbeat >= 15) {
          await stream.writeSSE({ event: "ping", data: "{}" });
          sinceHeartbeat = 0;
        }
      } catch {
        /* transient read error — keep following */
      }
    }
  });
});

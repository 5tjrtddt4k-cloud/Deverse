// ProjectContext — the contextSchema payload passed to all agents via createAgent.
// Port of apps/agents/tools/common.py + utils/tool_result.py (feat/bun-monorepo).
//
// NOT sent to the LLM. Tools access it via `runtime.context` (ToolRuntime.context).
// The Python version uses dataclasses; here we use Zod for the contextSchema param.

import { z } from "zod";
import path from "node:path";
import { realpathSync, existsSync } from "node:fs";

// ── ProjectContext schema (passed as contextSchema to createAgent) ────────────

export const ProjectContextSchema = z.object({
  // Identity
  user_id: z.string(),
  project_id: z.string(),
  thread_id: z.string(),

  // Workspace paths (on host filesystem)
  workspace_path: z.string(),
  backend_path: z.string(),       // workspace/backend/  (legacy)
  frontend_path: z.string(),      // workspace/frontend/ (legacy) or w1_{id} in bun_monorepo
  artifacts_path: z.string(),     // workspace/deverse_artifacts/  (planning docs only)

  // Container info (legacy / cloud)
  pod_name: z.string().default(""),
  backend_container: z.string().default(""),
  frontend_container: z.string().default(""),
  backend_port: z.number().default(8000),
  frontend_port: z.number().default(3000),

  // Project type + stack
  project_type: z.string().default("full_stack_app"),
  stack_type: z.string().nullable().optional(),

  // HITL resume answer (set when resuming after clarification)
  resume_answer: z.string().nullable().optional(),

  // Execution run ID (groups one user-triggered run for billing/events)
  run_id: z.string().nullable().optional(),

  // publish_fn: routes SSE events in-process. z.any() so Zod doesn't choke on a function.
  // Sub-agents inherit the same fn so events flow to the same SSE session.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  publish_fn: z.any().optional(),
});

export type ProjectContext = z.infer<typeof ProjectContextSchema>;

// ── Path helpers (port of ProjectContext.resolve_path / is_path_safe) ─────────

/**
 * Resolve a relative path to an absolute path within the project workspace.
 * Matches Python's resolve_path exactly:
 *   - "backend"  → backend_path
 *   - "frontend" → frontend_path
 *   - "deverse_artifacts" → artifacts_path
 *   - "artifacts/…"      → workspace/artifacts/…  (bun_monorepo actual source)
 *   - "."  or ""         → workspace_path
 *   - anything else      → artifacts_path (safe default)
 */
export function resolvePath(ctx: ProjectContext, relativePath: string): string {
  const p = relativePath.trim();
  if (!p || p === ".") return ctx.workspace_path;

  if (p === "backend") return ctx.backend_path;
  if (p === "frontend") return ctx.frontend_path;
  if (p === "deverse_artifacts") return ctx.artifacts_path;

  if (p.startsWith("backend/"))
    return path.join(ctx.backend_path, p.slice(8));
  if (p.startsWith("frontend/"))
    return path.join(ctx.frontend_path, p.slice(9));
  if (p.startsWith("deverse_artifacts/"))
    return path.join(ctx.artifacts_path, p.slice(18));
  if (p === "artifacts" || p.startsWith("artifacts/")) {
    const sub = p.startsWith("artifacts/") ? p.slice(10) : "";
    return sub
      ? path.join(ctx.workspace_path, "artifacts", sub)
      : path.join(ctx.workspace_path, "artifacts");
  }

  // Default: safe artifacts path
  return path.join(ctx.artifacts_path, p);
}

/**
 * Check that an absolute path is inside the workspace (symlink-safe sandbox).
 * Uses realpath to resolve symlinks before checking, same as Python's is_path_safe.
 */
export function isPathSafe(ctx: ProjectContext, absolutePath: string): boolean {
  try {
    const workspaceReal = existsSync(ctx.workspace_path)
      ? realpathSync(ctx.workspace_path)
      : ctx.workspace_path;

    // For paths that don't exist yet, realpath just resolves the portion that does.
    // Use path.normalize as fallback for non-existent paths.
    let pathReal: string;
    try {
      pathReal = realpathSync(absolutePath);
    } catch {
      pathReal = path.normalize(absolutePath);
    }

    const common = [workspaceReal, pathReal].reduce((a, b) => {
      const al = a.split(path.sep);
      const bl = b.split(path.sep);
      const shared = [];
      for (let i = 0; i < Math.min(al.length, bl.length); i++) {
        if (al[i] === bl[i]) shared.push(al[i]);
        else break;
      }
      return shared.join(path.sep);
    });

    return common === workspaceReal;
  } catch {
    return false;
  }
}

// ── AgentToolResult (port of utils/tool_result.py) ───────────────────────────

export enum ToolStatus {
  SUCCESS = "success",
  ERROR = "error",
  PARTIAL = "partial",
  RETRY = "retry",
}

export interface AgentToolResultData {
  success: boolean;
  data?: string | null;
  error_message?: string | null;
  error_code?: string | null;
  status: ToolStatus;
  metadata: Record<string, unknown>;
}

export class AgentToolResult {
  success: boolean;
  data: string | null;
  error_message: string | null;
  error_code: string | null;
  status: ToolStatus;
  metadata: Record<string, unknown>;

  constructor(data: AgentToolResultData) {
    this.success = data.success;
    this.data = data.data ?? null;
    this.error_message = data.error_message ?? null;
    this.error_code = data.error_code ?? null;
    this.status = data.success ? (data.status ?? ToolStatus.SUCCESS) : (data.status ?? ToolStatus.ERROR);
    this.metadata = data.metadata ?? {};
  }

  toString(): string {
    if (this.success) return this.data ?? "Success";
    return `Error: ${this.error_message ?? "Unknown error"}`;
  }

  static ok(data: string | null = null, metadata: Record<string, unknown> = {}): AgentToolResult {
    return new AgentToolResult({ success: true, data, status: ToolStatus.SUCCESS, metadata });
  }

  static error(
    message: string,
    code?: string,
    status: ToolStatus = ToolStatus.ERROR,
  ): AgentToolResult {
    return new AgentToolResult({
      success: false,
      error_message: message,
      error_code: code,
      status,
      metadata: {},
    });
  }

  static retry(message: string): AgentToolResult {
    return new AgentToolResult({
      success: false,
      error_message: message,
      status: ToolStatus.RETRY,
      metadata: {},
    });
  }
}

/** Convert any tool return (AgentToolResult | string | unknown) to string for ToolMessage content. */
export function toolResultToString(result: AgentToolResult | string | unknown): string {
  if (result instanceof AgentToolResult) return result.toString();
  if (typeof result === "string") return result;
  return String(result);
}

// ── Atomic write helper ───────────────────────────────────────────────────────

import { writeFileSync, renameSync, mkdirSync } from "node:fs";
import { randomBytes } from "node:crypto";

/** Write content atomically (write to tmp, then rename) to avoid corruption on crash. */
export function atomicWrite(filePath: string, content: string): void {
  const dir = path.dirname(filePath);
  mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.${randomBytes(6).toString("hex")}.tmp`;
  try {
    writeFileSync(tmp, content, "utf-8");
    renameSync(tmp, filePath);
  } catch (err) {
    try { writeFileSync(filePath, content, "utf-8"); } catch { /* ignore */ }
    throw err;
  }
}

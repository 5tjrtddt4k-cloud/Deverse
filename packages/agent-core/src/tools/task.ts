// Port of apps/agents/tools/task_tools.py (feat/bun-monorepo).
// update_task_status + batch_update_tasks — manage tasks.md checkbox state.
// Emits PHASE_START / PHASE_COMPLETE via publish_fn.

import { tool } from "@langchain/core/tools";
import type { ToolRuntime } from "@langchain/core/tools";
import { z } from "zod";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { type ProjectContext, AgentToolResult, atomicWrite } from "../context.js";

type RT = ToolRuntime<unknown, ProjectContext>;

const STATUS_MARKERS: Record<string, string> = {
  pending: "[ ]",
  in_progress: "[/]",
  complete: "[x]",
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function countProgress(lines: string[]): { total: number; completed: number; inProgress: number } {
  let total = 0, completed = 0, inProgress = 0;
  for (const ln of lines) {
    if (/- \[[ xX/]\]/.test(ln)) {
      total++;
      if (ln.includes("[x]") || ln.includes("[X]")) completed++;
      else if (ln.includes("[/]")) inProgress++;
    }
  }
  return { total, completed, inProgress };
}

function parseTaskDesc(updatedLine: string): string {
  const m = updatedLine.match(/\[.*?\]\s*\[(.*?)\]\s*(.+)$/);
  if (m) return m[2]!.trim();
  return updatedLine.replace(/- \[[ xX/]\]\s*/, "").trim();
}

function publishTaskEvent(
  ctx: ProjectContext,
  status: string,
  taskId: string,
  desc: string,
) {
  if (!ctx.project_id) return;
  const publish = ctx.publish_fn;
  if (!publish) return;

  if (status === "in_progress") {
    publish({ type: "PHASE_START", _sse_event: "PHASE_START", task_id: taskId, phase_title: desc, timestamp: Date.now() / 1000 });
  } else if (status === "complete") {
    publish({ type: "PHASE_COMPLETE", _sse_event: "PHASE_COMPLETE", task_id: taskId, phase_title: desc, timestamp: Date.now() / 1000 });
  }
}

// ── update_task_status ────────────────────────────────────────────────────────

export const updateTaskStatus = tool(
  async (
    { task_id, status = "complete", task_text }: {
      task_id?: string; status?: string; task_text?: string;
    },
    runtime: RT,
  ) => {
    const ctx = runtime?.context;
    if (!ctx) return AgentToolResult.error("No project context available.", "NO_CONTEXT").toString();

    const tasksPath = path.join(ctx.artifacts_path, "tasks.md");
    if (!existsSync(tasksPath))
      return AgentToolResult.error("tasks.md not found. Run the planner first.", "TASKS_NOT_FOUND").toString();

    if (!STATUS_MARKERS[status])
      return AgentToolResult.error(`Invalid status '${status}'. Use 'pending', 'in_progress', or 'complete'.`, "INVALID_STATUS").toString();

    const newMarker = `- ${STATUS_MARKERS[status]}`;
    const lines = readFileSync(tasksPath, "utf-8").split("\n");
    let updatedLine = "";
    let updated = false;

    if (task_id) {
      // ID-based matching (primary)
      const idPattern = new RegExp(`\\[${task_id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\]`);
      for (let i = 0; i < lines.length; i++) {
        if (idPattern.test(lines[i]!) && lines[i]!.trimStart().startsWith("- [")) {
          lines[i] = lines[i]!.replace(/- \[[ xX/]\]/, newMarker);
          updatedLine = lines[i]!;
          updated = true;
          break;
        }
      }
      if (!updated)
        return AgentToolResult.error(`Task ID '${task_id}' not found in tasks.md.`, "TASK_NOT_FOUND").toString();
    } else if (task_text) {
      // Fuzzy text matching (fallback)
      const normTarget = task_text.toLowerCase().trim();
      let bestScore = 0, bestIdx = -1;
      for (let i = 0; i < lines.length; i++) {
        if (!lines[i]!.trimStart().startsWith("- [")) continue;
        const lineText = lines[i]!.slice(6).toLowerCase().trim();
        if (lineText.includes(normTarget) || normTarget.includes(lineText)) {
          if (1.0 > bestScore) { bestScore = 1.0; bestIdx = i; }
        } else {
          // Simple word overlap score
          const tw = new Set(normTarget.split(/\s+/));
          const lw = new Set(lineText.split(/\s+/));
          const overlap = [...tw].filter(w => lw.has(w)).length;
          const score = overlap / Math.max(tw.size, lw.size, 1);
          if (score > bestScore) { bestScore = score; bestIdx = i; }
        }
      }
      if (bestIdx === -1 || bestScore < 0.6)
        return AgentToolResult.error(`Task not found matching: '${task_text}'.`, "TASK_NOT_FOUND").toString();
      lines[bestIdx] = lines[bestIdx]!.replace(/- \[[ xX/]\]/, newMarker);
      updatedLine = lines[bestIdx]!;
      updated = true;
    } else {
      return AgentToolResult.error("Must provide 'task_id'. Example: task_id='B1-01'", "MISSING_TASK_ID").toString();
    }

    atomicWrite(tasksPath, lines.join("\n"));

    if (updated && task_id) {
      const desc = parseTaskDesc(updatedLine);
      publishTaskEvent(ctx, status, task_id, desc);
    }

    const { total, completed, inProgress } = countProgress(lines);
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    const emoji = status === "pending" ? "○" : status === "in_progress" ? "◐" : "✓";
    return AgentToolResult.ok(
      `Updated task to ${emoji} ${status}:\n${updatedLine.trim()}\n\n📊 Progress: ${completed}/${total} complete, ${inProgress} in-progress (${pct}%)`,
      { task_id, status, progress_complete: completed, progress_total: total },
    ).toString();
  },
  {
    name: "update_task_status",
    description:
      "Mark a task as pending, in_progress, or complete in tasks.md. " +
      "Call immediately after completing each major task.",
    schema: z.object({
      task_id: z.string().optional().describe("Task ID like 'B1-01', 'F2-03'"),
      status: z.string().default("complete").describe("'pending', 'in_progress', or 'complete'"),
      task_text: z.string().optional().describe("DEPRECATED — use task_id instead"),
    }),
  },
);

// ── batch_update_tasks ────────────────────────────────────────────────────────

const TaskUpdateSchema = z.object({
  task_id: z.string(),
  status: z.string(),
});

export const batchUpdateTasks = tool(
  async ({ updates }: { updates: z.infer<typeof TaskUpdateSchema>[] }, runtime: RT) => {
    const ctx = runtime?.context;
    if (!ctx) return AgentToolResult.error("No project context available.", "NO_CONTEXT").toString();

    const tasksPath = path.join(ctx.artifacts_path, "tasks.md");
    if (!existsSync(tasksPath))
      return AgentToolResult.error("tasks.md not found.", "TASKS_NOT_FOUND").toString();

    const lines = readFileSync(tasksPath, "utf-8").split("\n");
    const results: string[] = [];

    for (const u of updates) {
      const marker = STATUS_MARKERS[u.status];
      if (!marker) { results.push(`[${u.task_id}]: invalid status '${u.status}'`); continue; }

      const idPat = new RegExp(`\\[${u.task_id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\]`);
      let found = false;
      for (let i = 0; i < lines.length; i++) {
        if (idPat.test(lines[i]!) && lines[i]!.trimStart().startsWith("- [")) {
          lines[i] = lines[i]!.replace(/- \[[ xX/]\]/, `- ${marker}`);
          results.push(`[${u.task_id}]: ${u.status}`);
          const desc = parseTaskDesc(lines[i]!);
          publishTaskEvent(ctx, u.status, u.task_id, desc);
          found = true;
          break;
        }
      }
      if (!found) results.push(`[${u.task_id}]: not found`);
    }

    atomicWrite(tasksPath, lines.join("\n"));
    const { total, completed } = countProgress(lines);
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return AgentToolResult.ok(
      `Batch updated ${updates.length} tasks:\n${results.join("\n")}\n\n📊 Progress: ${completed}/${total} (${pct}%)`,
      { tasks_updated: updates.length, progress_complete: completed, progress_total: total },
    ).toString();
  },
  {
    name: "batch_update_tasks",
    description: "Update multiple tasks at once.",
    schema: z.object({
      updates: z.array(TaskUpdateSchema).describe("List of {task_id, status} updates"),
    }),
  },
);

export const TASK_TOOLS = [updateTaskStatus, batchUpdateTasks];

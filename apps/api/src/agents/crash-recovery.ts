// Crash recovery — port of apps/agents/crash_recovery.py.
//
// On boot, mark projects that were mid-run when the server stopped as paused
// (reason='server_restart') so the UI shows a "Resume Work" banner. Progress is
// safe in the LangGraph checkpoint; the user resumes from where they left off.
//
// Called once from index.ts at startup. Heuristic mirrors Django exactly:
//   agent_paused=false AND status='ready' AND updated_at within 24h AND the
//   project has at least one chat message (i.e. an agent was actually started).

import { and, eq, gte, inArray } from "drizzle-orm";
import { db } from "../db/client";
import { projects, chatMessages } from "../db/schema";

const RECENT_WINDOW_MS = 24 * 60 * 60 * 1000; // 24h — covers overnight shutdowns.

export async function markCrashedProjectsAsPaused(): Promise<number> {
  try {
    const cutoff = new Date(Date.now() - RECENT_WINDOW_MS).toISOString();

    // Candidates: not already paused, ready workspace, recently active.
    const candidates = await db
      .select({ id: projects.id })
      .from(projects)
      .where(
        and(
          eq(projects.agent_paused, false),
          eq(projects.status, "ready"),
          gte(projects.updated_at, cutoff),
        ),
      );
    if (candidates.length === 0) {
      console.log("[crash-recovery] No projects were interrupted by server restart.");
      return 0;
    }

    // Keep only those that actually have chat history (agent was invoked). A
    // brand-new project that just reached 'ready' has no chat messages and must
    // NOT be paused.
    const candidateIds = candidates.map((c) => c.id);
    const withChat = await db
      .selectDistinct({ project_id: chatMessages.project_id })
      .from(chatMessages)
      .where(inArray(chatMessages.project_id, candidateIds));
    const resumableIds = withChat.map((r) => r.project_id);
    if (resumableIds.length === 0) {
      console.log("[crash-recovery] No projects were interrupted by server restart.");
      return 0;
    }

    await db
      .update(projects)
      .set({ agent_paused: true, paused_reason: "server_restart" })
      .where(inArray(projects.id, resumableIds));

    console.warn(
      `[crash-recovery] Marked ${resumableIds.length} project(s) paused (server_restart). ` +
        `Users will see "Resume Work". Progress is safe in LangGraph checkpoints.`,
    );
    return resumableIds.length;
  } catch (err) {
    console.error("[crash-recovery] Failed to mark crashed projects as paused:", err);
    return 0;
  }
}

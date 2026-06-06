// Port of apps/agents/utils/checkpointer.py (feat/bun-monorepo).
// Uses SqliteSaver (local) instead of PostgresSaver.
// JS runs on a single event loop — no thread-local needed; one shared instance is fine.
// concurrent_phase_executor uses Promise.all, not OS threads, so no connection contention.

import path from "node:path";
import { SqliteSaver } from "@langchain/langgraph-checkpoint-sqlite";

const DEFAULT_DB_PATH = process.env.CHECKPOINT_DB_PATH
  ?? path.join(process.env.DEVERSE_WORKSPACE_DIR ?? "/tmp/deverse", "checkpoints.db");

let _checkpointer: SqliteSaver | null = null;

/** Get (or lazily create) the shared SqliteSaver checkpointer. */
export function getCheckpointer(): SqliteSaver {
  if (!_checkpointer) {
    _checkpointer = SqliteSaver.fromConnString(DEFAULT_DB_PATH);
  }
  return _checkpointer;
}

/**
 * Delete all checkpoint rows for a specific thread_id.
 * Called before "initial" mode runs to start fresh (no stale state).
 */
export async function clearThreadCheckpoint(threadId: string): Promise<boolean> {
  try {
    const cp = getCheckpointer();
    await cp.deleteThread(threadId);
    return true;
  } catch {
    return false;
  }
}

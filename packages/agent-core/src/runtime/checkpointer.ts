// Port of apps/agents/utils/checkpointer.py (feat/bun-monorepo).
// Durable LangGraph checkpointer, Bun-native.
//
// ⚠️ better-sqlite3 (the dep of @langchain/langgraph-checkpoint-sqlite) ships a
// prebuilt Node native addon whose ABI does not match Bun's (NODE_MODULE_VERSION
// 127 vs 137) — `new Database()` throws under Bun. But `bun:sqlite` is
// better-sqlite3-API-compatible (prepare/exec/transaction + run/get/all/iterate),
// and importing SqliteSaver is side-effect-free (the native binding loads lazily
// on construction, not at import). So we reuse the real SqliteSaver logic and
// inject a bun:sqlite db, shimming the one missing method (.pragma). Result:
// durable WAL-backed checkpoints with zero native deps. JS runs on a single
// event loop — no thread-local needed; one shared instance is fine.

import path from "node:path";
import { mkdirSync } from "node:fs";
import { Database } from "bun:sqlite";
import { SqliteSaver } from "@langchain/langgraph-checkpoint-sqlite";

const DEFAULT_DB_PATH = process.env.CHECKPOINT_DB_PATH
  ?? path.join(process.env.DEVERSE_WORKSPACE_DIR ?? "/tmp/deverse", "checkpoints.db");

let _checkpointer: SqliteSaver | null = null;

/**
 * Adapt a bun:sqlite Database to the better-sqlite3 surface SqliteSaver uses
 * (prepare/exec/pragma/transaction). Two compat gaps are bridged:
 *  - `.pragma(str)`  — bun has none → run as `PRAGMA <str>` via exec.
 *  - statement `.get()` returns `null` on no-row in bun, but `undefined` in
 *    better-sqlite3; the saver checks `=== undefined`, so map `null → undefined`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function bunSqliteAdapter(db: Database): any {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const wrapStmt = (stmt: any) => ({
    get: (...a: unknown[]) => stmt.get(...a) ?? undefined,
    run: (...a: unknown[]) => stmt.run(...a),
    all: (...a: unknown[]) => stmt.all(...a),
    iterate: (...a: unknown[]) => stmt.iterate(...a),
  });
  return {
    prepare: (sql: string) => wrapStmt(db.prepare(sql)),
    exec: (sql: string) => db.exec(sql),
    pragma: (s: string) => db.exec(`PRAGMA ${s}`),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    transaction: (fn: (...a: any[]) => unknown) => db.transaction(fn),
  };
}

/** Get (or lazily create) the shared SqliteSaver checkpointer (bun:sqlite-backed). */
export function getCheckpointer(): SqliteSaver {
  if (!_checkpointer) {
    mkdirSync(path.dirname(DEFAULT_DB_PATH), { recursive: true });
    const db = new Database(DEFAULT_DB_PATH);
    _checkpointer = new SqliteSaver(bunSqliteAdapter(db) as never);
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

import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { env } from "../config/env";
import * as schema from "./schema";

// DATABASE_URL is "sqlite://<path>" locally (see config/env.ts). Strip the
// scheme to get the file path bun:sqlite expects. Postgres support comes later.
function resolveSqlitePath(url: string): string {
  return url.startsWith("sqlite://") ? url.slice("sqlite://".length) : url;
}

export const sqlite = new Database(resolveSqlitePath(env.DATABASE_URL));
// Django/Postgres enforce FKs; SQLite needs it switched on per-connection.
sqlite.exec("PRAGMA foreign_keys = ON;");

export const db = drizzle(sqlite, { schema });
export { schema };

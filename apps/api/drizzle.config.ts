import { defineConfig } from "drizzle-kit";

function resolveSqlitePath(url: string): string {
  return url.startsWith("sqlite://") ? url.slice("sqlite://".length) : url;
}

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  dbCredentials: {
    url: resolveSqlitePath(process.env.DATABASE_URL ?? "sqlite://./deverse.db"),
  },
});

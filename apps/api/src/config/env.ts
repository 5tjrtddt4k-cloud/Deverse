import { z } from "zod";

// Environment is validated once at boot. "keep configurable data at high levels."
// The OSS defaults run everything locally with no external services.
const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(8080),

  // Database: SQLite locally (zero install), Postgres in cloud. Drizzle reads this.
  DATABASE_URL: z.string().default("sqlite://./deverse.db"),

  // Workspace runtime seam (see @deverse/sandbox). "local" = subprocess, no containers.
  SANDBOX_DRIVER: z.enum(["local", "cloud"]).default("local"),

  // Where generated bun-monorepo workspaces live on disk (local driver).
  DEVERSE_WORKSPACE_DIR: z.string().default("./.deverse-workspaces"),
});

export type Env = z.infer<typeof EnvSchema>;

export const env: Env = EnvSchema.parse(process.env);

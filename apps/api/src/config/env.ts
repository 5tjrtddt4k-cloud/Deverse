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

  // --- Auth (mirrors Django SECRET_KEY + SIMPLE_JWT) -----------------------
  // HS256 signing key for access/refresh/sse JWTs. Dev default only — set a real
  // value in production. Matches Django's SIMPLE_JWT.SIGNING_KEY = SECRET_KEY.
  SECRET_KEY: z.string().default("dev-insecure-secret-change-me"),
  ACCESS_TOKEN_LIFETIME_HOURS: z.coerce.number().default(24),
  REFRESH_TOKEN_LIFETIME_DAYS: z.coerce.number().default(7),

  // Where the frontend lives — used for verification links + OAuth redirects.
  FRONTEND_URL: z.string().default("http://localhost:3000"),
  // Optional cookie domain (None/localhost in dev).
  COOKIE_DOMAIN: z.string().optional(),

  // Email backend: "console" prints the message (incl. verify URL) to stdout.
  EMAIL_BACKEND: z.enum(["console"]).default("console"),
  DEFAULT_FROM_EMAIL: z.string().default("noreply@deverse.app"),

  // --- OAuth (optional; routes return an error redirect if unset) ----------
  GOOGLE_OAUTH_CLIENT_ID: z.string().default(""),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().default(""),
  GOOGLE_OAUTH_REDIRECT_URI: z.string().default(""),
  GITHUB_OAUTH_CLIENT_ID: z.string().default(""),
  GITHUB_OAUTH_CLIENT_SECRET: z.string().default(""),
  GITHUB_OAUTH_REDIRECT_URI: z.string().default(""),
  // Symmetric key for encrypting stored GitHub tokens at rest. Falls back to
  // SECRET_KEY when unset (dev). Derived via SHA-256 in github/encryption.ts.
  GITHUB_TOKEN_ENCRYPTION_KEY: z.string().default(""),
});

export type Env = z.infer<typeof EnvSchema>;

export const env: Env = EnvSchema.parse(process.env);

// True when we should mark cookies Secure (HTTPS). Mirrors Django's
// `secure = not settings.DEBUG` toggle in set_auth_cookies.
export const isProd = env.NODE_ENV === "production";

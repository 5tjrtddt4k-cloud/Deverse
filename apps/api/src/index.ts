import { Hono } from "hono";
import { HealthSchema } from "@deverse/contracts";
import { env } from "./config/env";
import { createContainer } from "./container";
import { authRoutes } from "./auth/routes";
import { projectCrud } from "./projects/crud";
import { editorRoutes } from "./projects/editor-routes";
import { assetRoutes } from "./projects/assets-routes";
import { canvasRoutes } from "./projects/canvas-routes";
import { brandRoutes } from "./projects/brand-routes";
import { versionControlRoutes } from "./projects/version-control-routes";
import { lifecycleRoutes } from "./projects/lifecycle-routes";
import { dataRoutes, projectDataRoutes } from "./data-import/routes";
import { githubRoutes } from "./github/routes";
import { agentRoutes, markCrashedProjectsAsPaused } from "./agents";
import { billingRoutes } from "./billing/routes";
import { websocket, registerFileWs } from "./files/ws";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import { db } from "./db/client";

const startedAt = Date.now();
const container = createContainer();

// Apply DB migrations on boot (idempotent) so a fresh clone just works with
// `bun run dev` — no separate migrate step. Path resolves from this module so it
// works regardless of cwd. Non-fatal: log + continue if it can't run.
try {
  migrate(db, { migrationsFolder: new URL("../drizzle", import.meta.url).pathname });
} catch (err) {
  console.warn("[db] boot migration skipped:", err instanceof Error ? err.message : err);
}

const app = new Hono();

app.get("/", (c) => c.text("DEVERSE API"));

// Auth — mirrors Django apps/authentications mounted at /api/auth/.
app.route("/api/auth", authRoutes);

// Projects + editor + assets/canvas/brand + version control (apps/projects).
// projectCrud carries full /projects/ paths (collection-root trailing slash);
// the rest mount at /api/projects with /:id/ sub-paths.
app.route("/api", projectCrud);
app.route("/api/projects", editorRoutes);
app.route("/api/projects", assetRoutes);
app.route("/api/projects", canvasRoutes);
app.route("/api/projects", brandRoutes);
app.route("/api/projects", versionControlRoutes);
app.route("/api/projects", lifecycleRoutes);
app.route("/api/projects", projectDataRoutes);

// Data import (apps/data_import) — upload/preview + dataset replacement.
app.route("/api/data", dataRoutes);

// GitHub (apps/github) — connection, repos, project-repo, push, OAuth connect.
app.route("/api/github", githubRoutes);

// Agents (apps/agents) — SSE stream, chat/stop/resume, HITL, pause/status.
app.route("/api/agents", agentRoutes);

// Billing (apps/billing) — STUBBED in OSS: unmetered, always-healthy balance.
app.route("/api/billing", billingRoutes);

// File operations WebSocket (apps/files) at /ws/files/:project_id/.
registerFileWs(app);

// Liveness. The response is validated against the shared @deverse/contracts schema —
// proving the api ↔ contracts wire (the same schema web/sdk consume).
app.get("/health", (c) => {
  const body = HealthSchema.parse({
    status: "ok",
    service: "@deverse/api",
    version: "0.0.0",
    uptimeSeconds: (Date.now() - startedAt) / 1000,
  });
  return c.json(body);
});

// `container` is referenced so the sandbox seam is wired (and tree-shake-safe) even
// before any route uses it.
void container;

// Crash recovery: mark mid-run projects paused so the UI shows "Resume Work".
// Mirrors AgentsConfig.ready() → mark_crashed_projects_as_paused() on Daphne boot.
void markCrashedProjectsAsPaused();

// Exported for tests (importing this module does not start the server — Bun only
// serves the default export when this file is the entrypoint).
export { app };

export default {
  port: env.PORT,
  fetch: app.fetch,
  websocket,
};

console.log(`[api] listening on http://localhost:${env.PORT} (sandbox=${env.SANDBOX_DRIVER})`);

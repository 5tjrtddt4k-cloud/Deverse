import { Hono } from "hono";
import { HealthSchema } from "@deverse/contracts";
import { env } from "./config/env";
import { createContainer } from "./container";

const startedAt = Date.now();
const container = createContainer();

const app = new Hono();

app.get("/", (c) => c.text("DEVERSE API"));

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

export default {
  port: env.PORT,
  fetch: app.fetch,
};

console.log(`[api] listening on http://localhost:${env.PORT} (sandbox=${env.SANDBOX_DRIVER})`);

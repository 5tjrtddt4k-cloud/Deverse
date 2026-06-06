import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { rm } from "node:fs/promises";
import { eq, desc } from "drizzle-orm";
import { SystemMessage, HumanMessage } from "@langchain/core/messages";
import { getConfiguredModel, getOptimizerSystemPrompt } from "@deverse/agent-core";
import { db } from "../db/client";
import { projects, projectDeployments } from "../db/schema";
import { requireAuth, type AuthVariables } from "../auth/middleware";
import {
  serializeProject,
  serializeProjectStatus,
  validateProjectCreate,
  type ProjectCreateInput,
} from "./serializers";
import { allocatePort, releasePorts } from "./ports";
import { getOrCreateEditorConfig } from "./editor";
import { getOwnedProject, notFound } from "./owner";
import { getWorkspacePath } from "../files/utils";
import { dispatchWorkspaceBuild } from "./workspace-pipeline";
import { saveUploadedDataFile } from "../data-import/workspace-data";

// Port of ProjectViewSet (apps/projects/views.py) — the data-backed actions.
// Container lifecycle (recreate/wake/verify/restart) + workspace spawn are
// Phase 5 (workspace runtime) and are intentionally not implemented here.
// Mounted at /api (not /api/projects) with explicit /projects/ paths so the
// collection root resolves to "/api/projects/" with its trailing slash (a
// sub-app "/" route would drop it). Middleware is scoped to /projects/*.
export const projectCrud = new Hono<{ Variables: AuthVariables }>();

projectCrud.use("/projects/*", requireAuth);

const FRONTEND_ONLY = new Set(["frontend_only", "data_visualizer", "slides"]);

async function deploymentsFor(projectId: string) {
  return db
    .select()
    .from(projectDeployments)
    .where(eq(projectDeployments.project_id, projectId))
    .orderBy(desc(projectDeployments.created_at));
}

// GET /api/projects/ — list current user's projects (newest first).
projectCrud.get("/projects/", async (c) => {
  const user = c.get("user");
  const rows = await db
    .select()
    .from(projects)
    .where(eq(projects.user_id, user.id))
    .orderBy(desc(projects.created_at));

  const out = [];
  for (const p of rows) out.push(serializeProject(p, await deploymentsFor(p.id)));
  return c.json(out);
});

// POST /api/projects/optimize-prompt/ — stream an AI-optimized spec.
// Port of OptimizePromptView. SSE token stream: `data: {"token"|"done"|"error"}`.
// Registered before /projects/:id/ so "optimize-prompt" isn't read as an id.
const OPTIMIZER_TYPES = new Set(["full_stack_app", "frontend_only", "data_visualizer", "slides"]);

projectCrud.post("/projects/optimize-prompt/", async (c) => {
  const ctype = c.req.header("content-type") ?? "";
  let rawPrompt = "";
  let projectType = "full_stack_app";
  let themeId = "";
  const imageBlocks: Array<Record<string, unknown>> = [];

  if (ctype.includes("application/json")) {
    const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
    rawPrompt = String(body.raw_prompt ?? "").trim();
    projectType = String(body.project_type ?? "full_stack_app");
    themeId = String(body.theme_id ?? "").trim();
  } else {
    const body = await c.req.parseBody({ all: true }).catch(() => ({}) as Record<string, unknown>);
    rawPrompt = String(body.raw_prompt ?? "").trim();
    projectType = String(body.project_type ?? "full_stack_app");
    themeId = String(body.theme_id ?? "").trim();
    const imgs = body.images;
    const files = (Array.isArray(imgs) ? imgs : imgs ? [imgs] : []).filter(
      (f): f is File => f instanceof File,
    );
    for (const f of files.slice(0, 5)) {
      const b64 = Buffer.from(await f.arrayBuffer()).toString("base64");
      const mime = f.type || "image/png";
      imageBlocks.push({ type: "image_url", image_url: { url: `data:${mime};base64,${b64}` } });
    }
  }

  if (!rawPrompt) return c.json({ detail: "raw_prompt is required." }, 400);
  if (!OPTIMIZER_TYPES.has(projectType)) {
    return c.json(
      { detail: "project_type must be one of: full_stack_app, frontend_only, data_visualizer, slides." },
      400,
    );
  }

  const systemPrompt = getOptimizerSystemPrompt(projectType, {
    themeActive: Boolean(themeId),
    imageContext: imageBlocks.length ? `${imageBlocks.length} reference image(s) attached.` : "",
  });
  const model = await getConfiguredModel("optimizer");
  const human = imageBlocks.length
    ? new HumanMessage({ content: [{ type: "text", text: rawPrompt }, ...imageBlocks] as never })
    : new HumanMessage(rawPrompt);

  return streamSSE(c, async (stream) => {
    try {
      const tokenStream = await model.stream([new SystemMessage(systemPrompt), human]);
      for await (const chunk of tokenStream) {
        const text =
          typeof chunk.content === "string"
            ? chunk.content
            : Array.isArray(chunk.content)
              ? chunk.content
                  .map((b: unknown) =>
                    b && typeof b === "object" && (b as Record<string, unknown>).type === "text"
                      ? String((b as Record<string, unknown>).text ?? "")
                      : "",
                  )
                  .join("")
              : "";
        if (text) await stream.writeSSE({ data: JSON.stringify({ token: text }) });
      }
      await stream.writeSSE({ data: JSON.stringify({ done: true }) });
    } catch (err) {
      await stream.writeSSE({
        data: JSON.stringify({ error: err instanceof Error ? err.message : "Optimization failed." }),
      });
    }
  });
});

// POST /api/projects/ — create a project + allocate ports + editor config.
// NOTE: the Django create also spawns the workspace/agent in a background
// thread; that's the Phase-5 seam. The project is created with status
// 'pending' and the same client-facing message.
projectCrud.post("/projects/", async (c) => {
  const user = c.get("user");

  let body: ProjectCreateInput;
  const contentType = c.req.header("Content-Type") ?? "";
  if (contentType.includes("application/json")) {
    body = await c.req.json().catch(() => ({}) as ProjectCreateInput);
  } else {
    body = (await c.req.parseBody().catch(() => ({}))) as ProjectCreateInput;
  }

  const validated = validateProjectCreate(body);
  if (!validated.ok) return c.json(validated.errors, 400);
  const data = validated.data;

  const isFrontendOnly = FRONTEND_ONLY.has(data.project_type);

  // Insert first (FK target for port allocation), then allocate + update.
  const [created] = await db
    .insert(projects)
    .values({
      user_id: user.id,
      name: data.name,
      description: data.description,
      project_type: data.project_type,
      stack_type: data.stack_type as never,
      theme_id: data.theme_id,
      theme_config: data.theme_config,
      data_schema_cache: data.data_schema_cache,
      frontend_port: 0, // placeholder, set below
    })
    .returning();
  const project = created!;

  const backendPort = isFrontendOnly ? null : await allocatePort(project.id, "backend");
  const frontendPort = await allocatePort(project.id, "frontend");

  const [updated] = await db
    .update(projects)
    .set({ backend_port: backendPort, frontend_port: frontendPort })
    .where(eq(projects.id, project.id))
    .returning();

  // Persist the uploaded dataset (data_visualizer/slides) so the pipeline can
  // write frontend/data/<sheet>.json before the initial build (9a + 9c).
  const rawFile = (body as { data_source_file?: unknown }).data_source_file;
  if (rawFile instanceof File) {
    const srcPath = await saveUploadedDataFile(project.id, rawFile);
    await db.update(projects).set({ data_source_file: srcPath }).where(eq(projects.id, project.id));
  }

  // Auto-create editor config + default Desktop frame (Django post_save signal).
  await getOrCreateEditorConfig(project.id);

  // Build the workspace + dispatch the initial agent build in the background
  // (Django's ProjectViewSet.create spawns a thread for this). Fire-and-forget
  // so the response stays immediate; /setup polls status → 'ready'.
  dispatchWorkspaceBuild(project.id, user.id);

  return c.json(
    {
      id: updated!.id,
      name: updated!.name,
      status: updated!.status,
      message:
        "Project creation initiated. Workspace is being set up in the background.",
    },
    201,
  );
});

// GET /api/projects/{id}/ — retrieve.
projectCrud.get("/projects/:id/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  return c.json(serializeProject(project, await deploymentsFor(project.id)));
});

// GET /api/projects/{id}/status/ — lightweight status for polling.
projectCrud.get("/projects/:id/status/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  return c.json(
    serializeProjectStatus(project, await deploymentsFor(project.id)),
  );
});

// POST /api/projects/{id}/ai/generate/ — RETIRED (no silent 404).
// The old visual-editor "generate code" endpoint (apps/projects/ai_views.py) was
// removed from the production spec (feat/bun-monorepo) and superseded by the
// agent chat. The frontend's lib/ai/* module is dead (no component calls it).
// We don't port it; we return a clear 501 so any stray call fails loudly.
projectCrud.post("/projects/:id/ai/generate/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  return c.json(
    {
      error:
        "Inline AI generate was removed — use the agent chat (POST /api/agents/projects/:id/chat/).",
    },
    501,
  );
});

// DELETE /api/projects/{id}/ — delete row (cascade) + workspace files.
// Podman/db/Traefik cleanup is Phase 5.
projectCrud.delete("/projects/:id/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);

  const name = project.name;
  await releasePorts(project.id);
  await db.delete(projects).where(eq(projects.id, project.id));

  try {
    await rm(getWorkspacePath(project.id), { recursive: true, force: true });
  } catch {
    /* workspace may not exist yet */
  }

  return c.json({
    message: `Project "${name}" deleted successfully`,
    cleanup: {},
  });
});

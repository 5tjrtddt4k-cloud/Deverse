import { Hono } from "hono";
import { rm } from "node:fs/promises";
import { eq, desc } from "drizzle-orm";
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

  // Auto-create editor config + default Desktop frame (Django post_save signal).
  await getOrCreateEditorConfig(project.id);

  // Phase 5 seam: WorkspaceService.create_workspace(...) would start here.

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

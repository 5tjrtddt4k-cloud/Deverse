import { Hono } from "hono";
import { and, eq } from "drizzle-orm";
import { db } from "../db/client";
import { editorConfigs, editorFrames } from "../db/schema";
import { requireAuth, type AuthVariables } from "../auth/middleware";
import { getOwnedProject, notFound } from "./owner";
import {
  getOrCreateEditorConfig,
  listFrames,
  serializeEditorConfig,
  serializeFrame,
} from "./editor";

// Port of editor_views.py — editor config + frames, nested under projects.
export const editorRoutes = new Hono<{ Variables: AuthVariables }>();

editorRoutes.use("*", requireAuth);

// ── Editor config ─────────────────────────────────────────────────────────

// GET /api/projects/{id}/editor-config/ — auto-creates if missing.
editorRoutes.get("/:id/editor-config/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  const config = await getOrCreateEditorConfig(project.id);
  return c.json(serializeEditorConfig(config, await listFrames(config.id)));
});

// PATCH /api/projects/{id}/editor-config/ — update canvas/editor state.
editorRoutes.patch("/:id/editor-config/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  const config = await getOrCreateEditorConfig(project.id);

  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const patch: Record<string, unknown> = {};

  for (const f of [
    "zoom",
    "pan_x",
    "pan_y",
    "background_color",
    "selected_frame_id",
    "last_open_file",
    "last_undo_stack_size",
  ]) {
    if (f in body) patch[f] = body[f];
  }

  // Field validators (EditorConfigUpdateSerializer).
  if ("last_selected_oids" in body) {
    const oids = body.last_selected_oids;
    if (!Array.isArray(oids))
      return c.json({ last_selected_oids: ["Must be a list of OID strings"] }, 400);
    if (oids.length > 100)
      return c.json(
        { last_selected_oids: ["Maximum 100 selected elements allowed"] },
        400,
      );
    if (!oids.every((o) => typeof o === "string"))
      return c.json({ last_selected_oids: ["Each OID must be a string"] }, 400);
    patch.last_selected_oids = oids;
  }
  if (
    "last_open_file" in patch &&
    typeof patch.last_open_file === "string" &&
    patch.last_open_file.includes("..")
  ) {
    return c.json({ last_open_file: ["Invalid file path"] }, 400);
  }

  if (Object.keys(patch).length > 0) {
    await db.update(editorConfigs).set(patch).where(eq(editorConfigs.id, config.id));
  }
  const fresh = (await db.query.editorConfigs.findFirst({
    where: eq(editorConfigs.id, config.id),
  }))!;
  return c.json(serializeEditorConfig(fresh, await listFrames(config.id)));
});

// ── Frames ──────────────────────────────────────────────────────────────────

// GET /api/projects/{id}/editor-config/frames/ — list.
editorRoutes.get("/:id/editor-config/frames/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  const config = await getOrCreateEditorConfig(project.id);
  const frames = await listFrames(config.id);
  return c.json(frames.map(serializeFrame));
});

// POST /api/projects/{id}/editor-config/frames/ — create.
editorRoutes.post("/:id/editor-config/frames/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  const config = await getOrCreateEditorConfig(project.id);

  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  if (typeof body.name !== "string" || !body.name) {
    return c.json({ name: ["This field is required."] }, 400);
  }

  // Default order = current frame count (matches the view).
  let order: number;
  if ("order" in body && typeof body.order === "number") {
    order = body.order;
  } else {
    const existing = await listFrames(config.id);
    order = existing.length;
  }

  const [frame] = await db
    .insert(editorFrames)
    .values({
      editor_config_id: config.id,
      name: body.name,
      width: typeof body.width === "number" ? body.width : undefined,
      height: typeof body.height === "number" ? body.height : undefined,
      x: typeof body.x === "number" ? body.x : undefined,
      y: typeof body.y === "number" ? body.y : undefined,
      order,
    })
    .returning();
  return c.json(serializeFrame(frame!), 201);
});

// POST /api/projects/{id}/editor-config/frames/bulk_update/ — batch update.
editorRoutes.post("/:id/editor-config/frames/bulk_update/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  const config = await getOrCreateEditorConfig(project.id);

  const body = (await c.req.json().catch(() => ({}))) as {
    frames?: Record<string, unknown>[];
  };
  const updated = [];
  for (const fd of body.frames ?? []) {
    const frameId = fd.id;
    if (!frameId || typeof frameId !== "string") continue;
    const patch: Record<string, unknown> = {};
    for (const f of ["name", "width", "height", "x", "y", "order"]) {
      if (f in fd) patch[f] = fd[f];
    }
    const [row] = await db
      .update(editorFrames)
      .set(patch)
      .where(
        and(
          eq(editorFrames.id, frameId),
          eq(editorFrames.editor_config_id, config.id),
        ),
      )
      .returning();
    if (row) updated.push(serializeFrame(row));
  }
  return c.json({ frames: updated });
});

// GET /api/projects/{id}/editor-config/frames/{frameId}/ — retrieve.
editorRoutes.get("/:id/editor-config/frames/:frameId/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  const config = await getOrCreateEditorConfig(project.id);
  const frame = await db.query.editorFrames.findFirst({
    where: and(
      eq(editorFrames.id, c.req.param("frameId")),
      eq(editorFrames.editor_config_id, config.id),
    ),
  });
  if (!frame) return notFound(c);
  return c.json(serializeFrame(frame));
});

// PATCH /api/projects/{id}/editor-config/frames/{frameId}/ — update.
editorRoutes.patch("/:id/editor-config/frames/:frameId/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  const config = await getOrCreateEditorConfig(project.id);

  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  for (const f of ["name", "width", "height", "x", "y", "order"]) {
    if (f in body) patch[f] = body[f];
  }
  const [row] = await db
    .update(editorFrames)
    .set(patch)
    .where(
      and(
        eq(editorFrames.id, c.req.param("frameId")),
        eq(editorFrames.editor_config_id, config.id),
      ),
    )
    .returning();
  if (!row) return notFound(c);
  return c.json(serializeFrame(row));
});

// DELETE /api/projects/{id}/editor-config/frames/{frameId}/ — destroy.
editorRoutes.delete("/:id/editor-config/frames/:frameId/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  const config = await getOrCreateEditorConfig(project.id);
  const [row] = await db
    .delete(editorFrames)
    .where(
      and(
        eq(editorFrames.id, c.req.param("frameId")),
        eq(editorFrames.editor_config_id, config.id),
      ),
    )
    .returning();
  if (!row) return notFound(c);
  return c.body(null, 204);
});

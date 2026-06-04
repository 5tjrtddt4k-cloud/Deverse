import { Hono } from "hono";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { and, eq, asc } from "drizzle-orm";
import { db } from "../db/client";
import { canvasImages, canvasSketches } from "../db/schema";
import { requireAuth, type AuthVariables } from "../auth/middleware";
import { getOwnedProject, notFound } from "./owner";
import { getWorkspacePath, isSafePath } from "../files/utils";
import { guessMimeType } from "../files/mime";
import { serializeCanvasImage } from "./serializers";

// Port of the Canvas Images + Canvas Sketch actions on ProjectViewSet.
export const canvasRoutes = new Hono<{ Variables: AuthVariables }>();
canvasRoutes.use("*", requireAuth);

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/svg+xml",
]);
const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg"]);
const MAX_SIZE = 10 * 1024 * 1024;

function canvasDir(projectId: string): string {
  return path.join(getWorkspacePath(projectId), "frontend", "public", "images", "canvas");
}

function num(v: unknown, fallback: number): number {
  const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : fallback;
}

// GET|POST /api/projects/{id}/canvas-images/
canvasRoutes.on(["GET", "POST"], "/:id/canvas-images/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);

  if (c.req.method === "GET") {
    const rows = await db
      .select()
      .from(canvasImages)
      .where(eq(canvasImages.project_id, project.id))
      .orderBy(asc(canvasImages.created_at));
    return c.json(rows.map(serializeCanvasImage));
  }

  // POST — upload
  const body = await c.req.parseBody();
  const file = body.file;
  if (!(file instanceof File)) {
    return c.json({ error: "No file provided." }, 400);
  }
  if (file.size > MAX_SIZE) return c.json({ error: "File too large. Max 10MB." }, 400);

  const ext = path.extname(file.name).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return c.json(
      { error: `File type not allowed. Allowed: ${[...ALLOWED_EXTENSIONS].sort().join(", ")}` },
      400,
    );
  }
  const contentType = file.type || "";
  if (!ALLOWED_TYPES.has(contentType)) {
    return c.json({ error: `Content type "${contentType}" not allowed.` }, 400);
  }

  let safeName = path.basename(file.name).replace(/[^\w.\-]/g, "_");
  if (!safeName || safeName.startsWith(".")) safeName = `canvas_${project.id}${ext}`;

  const dir = canvasDir(project.id);
  await mkdir(dir, { recursive: true });
  const dest = path.join(dir, safeName);
  if (!isSafePath(getWorkspacePath(project.id), dest)) {
    return c.json({ error: "Invalid file path." }, 400);
  }
  await writeFile(dest, Buffer.from(await file.arrayBuffer()));
  const size = statSync(dest).size;

  const [row] = await db
    .insert(canvasImages)
    .values({
      project_id: project.id,
      filename: safeName,
      file_path: `frontend/public/images/canvas/${safeName}`,
      mime_type: guessMimeType(safeName) || contentType,
      file_size: size,
      x: num(body.x, 0),
      y: num(body.y, 0),
      width: num(body.width, 400),
      height: num(body.height, 300),
    })
    .returning();
  return c.json(serializeCanvasImage(row!), 201);
});

// PATCH|DELETE /api/projects/{id}/canvas-images/{imageId}/
canvasRoutes.on(["PATCH", "DELETE"], "/:id/canvas-images/:imageId/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);

  const image = await db.query.canvasImages.findFirst({
    where: and(
      eq(canvasImages.id, c.req.param("imageId")),
      eq(canvasImages.project_id, project.id),
    ),
  });
  if (!image) return c.json({ error: "Canvas image not found." }, 404);

  if (c.req.method === "DELETE") {
    const filePath = path.join(canvasDir(project.id), image.filename);
    if (existsSync(filePath) && statSync(filePath).isFile()) await unlink(filePath);
    await db.delete(canvasImages).where(eq(canvasImages.id, image.id));
    return c.body(null, 204);
  }

  // PATCH — update position/size
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const patch: Record<string, number> = {};
  for (const f of ["x", "y", "width", "height"] as const) {
    if (f in body) patch[f] = num(body[f], image[f]);
  }
  const [row] = await db
    .update(canvasImages)
    .set(patch)
    .where(eq(canvasImages.id, image.id))
    .returning();
  return c.json(serializeCanvasImage(row!));
});

// GET /api/projects/{id}/canvas-images/files/{filename} — serve.
canvasRoutes.get("/:id/canvas-images/files/:filename{.+}", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  const filePath = path.join(canvasDir(project.id), c.req.param("filename"));
  if (!isSafePath(getWorkspacePath(project.id), filePath)) {
    return c.json({ error: "Invalid path." }, 400);
  }
  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    return c.json({ error: "File not found." }, 404);
  }
  return new Response(Bun.file(filePath), {
    headers: { "Content-Type": guessMimeType(filePath) },
  });
});

// GET|PUT /api/projects/{id}/sketch/
canvasRoutes.on(["GET", "PUT"], "/:id/sketch/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);

  if (c.req.method === "GET") {
    const sketch = await db.query.canvasSketches.findFirst({
      where: eq(canvasSketches.project_id, project.id),
    });
    return c.json({ strokes: sketch?.strokes ?? [] });
  }

  // PUT — save strokes (update_or_create)
  const body = (await c.req.json().catch(() => ({}))) as { strokes?: unknown };
  if (!Array.isArray(body.strokes)) {
    return c.json({ error: "strokes must be an array." }, 400);
  }
  const existing = await db.query.canvasSketches.findFirst({
    where: eq(canvasSketches.project_id, project.id),
  });
  if (existing) {
    await db
      .update(canvasSketches)
      .set({ strokes: body.strokes })
      .where(eq(canvasSketches.id, existing.id));
  } else {
    await db
      .insert(canvasSketches)
      .values({ project_id: project.id, strokes: body.strokes });
  }
  return c.json({ strokes: body.strokes });
});

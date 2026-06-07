import { Hono } from "hono";
import { readdir, mkdir, writeFile, unlink } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { Asset } from "@deverse/contracts";
import { requireAuth, type AuthVariables } from "../auth/middleware";
import { getOwnedProject, notFound } from "./owner";
import { getWorkspacePath, isSafePath } from "../files/utils";
import { guessMimeType } from "../files/mime";

// Port of the asset-management actions on ProjectViewSet (views.py).
export const assetRoutes = new Hono<{ Variables: AuthVariables }>();
assetRoutes.use("*", requireAuth);

const ALLOWED_ASSET_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/svg+xml",
  "image/x-icon",
  "image/vnd.microsoft.icon",
]);
const ALLOWED_ASSET_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".gif",
  ".webp",
  ".svg",
  ".ico",
]);
const MAX_ASSET_SIZE = 5 * 1024 * 1024;

function assetsDir(projectId: string): string {
  return path.join(getWorkspacePath(projectId), "frontend", "public", "images");
}

function sanitizeName(name: string, ext: string): string {
  let safe = path.basename(name).replace(/[^\w.\-]/g, "_");
  if (!safe || safe.startsWith(".")) safe = `upload${ext}`;
  return safe;
}

// GET|POST /api/projects/{id}/assets/
assetRoutes.on(["GET", "POST"], "/:id/assets/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  const dir = assetsDir(project.id);

  if (c.req.method === "GET") {
    if (!existsSync(dir)) return c.json([]);
    const out: Asset[] = [];
    for (const entry of await readdir(dir)) {
      const full = path.join(dir, entry);
      if (!statSync(full).isFile()) continue;
      const ext = path.extname(entry).toLowerCase();
      if (!ALLOWED_ASSET_EXTENSIONS.has(ext)) continue;
      out.push(
        Asset.parse({
          name: entry,
          path: `/images/${entry}`,
          size: statSync(full).size,
          type: guessMimeType(entry),
        }),
      );
    }
    out.sort((a, b) => a.name.localeCompare(b.name));
    return c.json(out);
  }

  // POST — upload
  const body = await c.req.parseBody();
  const file = body.file;
  if (!(file instanceof File)) {
    return c.json({ error: 'No file provided. Send a file in the "file" field.' }, 400);
  }
  if (file.size > MAX_ASSET_SIZE) {
    return c.json(
      { error: `File too large. Maximum size is ${MAX_ASSET_SIZE / (1024 * 1024)}MB.` },
      400,
    );
  }
  const ext = path.extname(file.name).toLowerCase();
  if (!ALLOWED_ASSET_EXTENSIONS.has(ext)) {
    return c.json(
      { error: `File type not allowed. Allowed: ${[...ALLOWED_ASSET_EXTENSIONS].sort().join(", ")}` },
      400,
    );
  }
  const contentType = file.type || "";
  if (!ALLOWED_ASSET_TYPES.has(contentType)) {
    return c.json({ error: `Content type "${contentType}" not allowed.` }, 400);
  }

  const safeName = sanitizeName(file.name, ext);
  await mkdir(dir, { recursive: true });
  const dest = path.join(dir, safeName);
  if (!isSafePath(getWorkspacePath(project.id), dest)) {
    return c.json({ error: "Invalid file path." }, 400);
  }
  await writeFile(dest, Buffer.from(await file.arrayBuffer()));
  const size = statSync(dest).size;
  return c.json(
    { name: safeName, path: `/images/${safeName}`, size, type: guessMimeType(safeName) || contentType },
    201,
  );
});

// GET /api/projects/{id}/assets/files/{filename} — serve.
assetRoutes.get("/:id/assets/files/:filename{.+}", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  const filePath = path.join(assetsDir(project.id), c.req.param("filename"));
  if (!isSafePath(getWorkspacePath(project.id), filePath)) {
    return c.json({ error: "Invalid file path." }, 400);
  }
  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    return c.json({ error: "File not found." }, 404);
  }
  return new Response(Bun.file(filePath), {
    headers: { "Content-Type": guessMimeType(filePath) },
  });
});

// DELETE /api/projects/{id}/assets/delete/{filename} — delete.
assetRoutes.delete("/:id/assets/delete/:filename{.+}", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  const filePath = path.join(assetsDir(project.id), c.req.param("filename"));
  if (!isSafePath(getWorkspacePath(project.id), filePath)) {
    return c.json({ error: "Invalid file path." }, 400);
  }
  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    return c.json({ error: "File not found." }, 404);
  }
  await unlink(filePath);
  return c.body(null, 204);
});

// Data-import endpoints — port of apps/data_import/views.py.
//   POST /api/data/upload/              (preview: parse + analyze → schema)
//   POST /api/projects/:id/update-data/ (replace dataset for a data project)

import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { db } from "../db/client";
import { projects } from "../db/schema";
import { requireAuth, type AuthVariables } from "../auth/middleware";
import { getOwnedProject, notFound } from "../projects/owner";
import { parseDataFile, UnsupportedFileType } from "./parse";
import { analyzeSheets, validateSchemaCompatibility, type DataSchema } from "./analyze";
import { saveUploadedDataFile, writeWorkspaceDataSheets } from "./workspace-data";

async function parseUploaded(file: File): Promise<ReturnType<typeof parseDataFile>> {
  const text = await file.text();
  return parseDataFile(file.name, text);
}

// ── POST /api/data/upload/ — parse + analyze, return schema preview (no persist) ─
export const dataRoutes = new Hono<{ Variables: AuthVariables }>();
dataRoutes.use("*", requireAuth);

dataRoutes.post("/upload/", async (c) => {
  const body = await c.req.parseBody().catch(() => ({}) as Record<string, unknown>);
  const file = body.file;
  if (!(file instanceof File)) return c.json({ error: "No file provided" }, 400);

  let sheets;
  try {
    sheets = await parseUploaded(file);
  } catch (err) {
    if (err instanceof UnsupportedFileType) {
      return c.json(
        { error: `Unsupported file type: .${err.ext}. Use .csv or .tsv (Excel coming soon).` },
        400,
      );
    }
    return c.json({ error: `Failed to parse file: ${err instanceof Error ? err.message : String(err)}` }, 422);
  }
  if (!sheets.length) {
    return c.json(
      { error: "File contains no data. Ensure it has headers and rows." },
      422,
    );
  }

  const schema = analyzeSheets(sheets);
  return c.json({ schema, file_name: file.name, file_size: file.size });
});

// ── POST /api/projects/:id/update-data/ — replace dataset for a data project ────
export const projectDataRoutes = new Hono<{ Variables: AuthVariables }>();
projectDataRoutes.use("/:id/update-data/", requireAuth);

projectDataRoutes.post("/:id/update-data/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  if (!["data_visualizer", "slides"].includes(project.project_type)) {
    return c.json({ error: "Only data projects support data updates" }, 400);
  }

  const body = await c.req.parseBody().catch(() => ({}) as Record<string, unknown>);
  const file = body.file;
  if (!(file instanceof File)) return c.json({ error: "No file provided" }, 400);
  const force = String(body.force ?? "false").toLowerCase() === "true";

  let sheets;
  try {
    sheets = await parseUploaded(file);
  } catch (err) {
    if (err instanceof UnsupportedFileType) {
      return c.json({ error: `Unsupported file type: .${err.ext}. Use .csv or .tsv.` }, 400);
    }
    return c.json({ error: `Failed to parse file: ${err instanceof Error ? err.message : String(err)}` }, 422);
  }
  if (!sheets.length) return c.json({ error: "File contains no data" }, 422);

  const newSchema = analyzeSheets(sheets);
  const oldSchema = project.data_schema_cache as DataSchema | null;
  const compatibility = oldSchema ? validateSchemaCompatibility(oldSchema, newSchema) : null;

  if (compatibility && !compatibility.compatible && !force) {
    return c.json(
      { compatible: false, diff: compatibility, message: "Schema has changed. Send force=true to update anyway." },
      409,
    );
  }

  try {
    await writeWorkspaceDataSheets(project.id, sheets);
    const srcPath = await saveUploadedDataFile(project.id, file);
    await db
      .update(projects)
      .set({ data_schema_cache: newSchema as never, data_source_file: srcPath })
      .where(eq(projects.id, project.id));
  } catch (err) {
    return c.json(
      { error: `Failed to write data files: ${err instanceof Error ? err.message : String(err)}` },
      500,
    );
  }

  return c.json({
    success: true,
    schema: newSchema,
    file_name: file.name,
    file_size: file.size,
    compatibility,
  });
});

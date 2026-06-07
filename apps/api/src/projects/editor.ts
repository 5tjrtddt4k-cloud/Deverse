import { eq, asc } from "drizzle-orm";
import { EditorConfig, EditorFrame } from "@deverse/contracts";
import { db } from "../db/client";
import { editorConfigs, editorFrames } from "../db/schema";

// Mirrors editor_serializers.py field lists; validated against @deverse/contracts.

type ConfigRow = typeof editorConfigs.$inferSelect;
type FrameRow = typeof editorFrames.$inferSelect;

export function serializeFrame(f: FrameRow) {
  return EditorFrame.parse({
    id: f.id,
    name: f.name,
    width: f.width,
    height: f.height,
    x: f.x,
    y: f.y,
    order: f.order,
    artifact_id: f.artifact_id,
    artifact_url: f.artifact_url,
    created_at: f.created_at,
    updated_at: f.updated_at,
  });
}

export function serializeEditorConfig(c: ConfigRow, frames: FrameRow[]) {
  return EditorConfig.parse({
    id: c.id,
    zoom: c.zoom,
    pan_x: c.pan_x,
    pan_y: c.pan_y,
    background_color: c.background_color,
    selected_frame_id: c.selected_frame_id,
    last_selected_oids: c.last_selected_oids,
    last_open_file: c.last_open_file,
    last_undo_stack_size: c.last_undo_stack_size,
    frames: frames.map(serializeFrame),
    created_at: c.created_at,
    updated_at: c.updated_at,
  });
}

export async function listFrames(configId: string): Promise<FrameRow[]> {
  return db
    .select()
    .from(editorFrames)
    .where(eq(editorFrames.editor_config_id, configId))
    .orderBy(asc(editorFrames.order), asc(editorFrames.created_at));
}

/**
 * Get the project's editor config, creating it (+ a default Desktop frame)
 * if missing. Mirrors the post_save signal and the view's get_or_create_config.
 */
export async function getOrCreateEditorConfig(
  projectId: string,
): Promise<ConfigRow> {
  const existing = await db.query.editorConfigs.findFirst({
    where: eq(editorConfigs.project_id, projectId),
  });
  if (existing) return existing;

  const [config] = await db
    .insert(editorConfigs)
    .values({ project_id: projectId })
    .returning();
  await db.insert(editorFrames).values({
    editor_config_id: config!.id,
    name: "Desktop",
    width: 1280,
    height: 800,
    x: 0,
    y: 0,
    order: 0,
  });
  return config!;
}

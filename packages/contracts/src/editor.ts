import { z } from "zod";

// Editor wire shapes — what apps/api serializes (serializeEditorConfig /
// serializeFrame / serializeCanvasImage + the assets listing) and the web
// editor consumes. snake_case to match the API.

export const EditorFrame = z.object({
  id: z.string(),
  name: z.string(),
  width: z.number(),
  height: z.number(),
  x: z.number(),
  y: z.number(),
  order: z.number(),
  artifact_id: z.string().nullable(),
  artifact_url: z.string().nullable(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});
export type EditorFrame = z.infer<typeof EditorFrame>;

export const EditorConfig = z.object({
  id: z.string(),
  zoom: z.number(),
  pan_x: z.number(),
  pan_y: z.number(),
  background_color: z.string(),
  selected_frame_id: z.string().nullable(),
  last_selected_oids: z.array(z.string()),
  last_open_file: z.string().nullable(),
  last_undo_stack_size: z.number(),
  frames: z.array(EditorFrame),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});
export type EditorConfig = z.infer<typeof EditorConfig>;

// A project asset (image in frontend/public/images/), as listed by the API.
export const Asset = z.object({
  name: z.string(),
  path: z.string(),
  size: z.number(),
  type: z.string(),
});
export type Asset = z.infer<typeof Asset>;

// A reference image placed on the canvas (serializeCanvasImage).
export const CanvasImage = z.object({
  id: z.string(),
  filename: z.string(),
  mime_type: z.string(),
  file_size: z.number(),
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
  url: z.string(),
  created_at: z.string(),
});
export type CanvasImage = z.infer<typeof CanvasImage>;

// Persist uploaded datasets into the workspace — port of the data-file writing
// in DataUpdateView + WorkspaceService._write_data_files. Each sheet becomes
// frontend/data/<sheet>.json (the layout the data_visualizer/slides artifacts read).

import path from "node:path";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { env } from "../config/env";
import { getWorkspacePath } from "../files/utils";
import { parseDataFile, type Sheet } from "./parse";

function uploadsDir(projectId: string): string {
  return path.join(path.resolve(env.DEVERSE_WORKSPACE_DIR), ".uploads", projectId);
}

/** Save a raw uploaded data file to the per-project uploads dir; returns its path. */
export async function saveUploadedDataFile(projectId: string, file: File): Promise<string> {
  const dir = uploadsDir(projectId);
  await mkdir(dir, { recursive: true });
  const safe = path.basename(file.name).replace(/[^\w.\-]/g, "_") || "data.csv";
  const dest = path.join(dir, safe);
  await writeFile(dest, Buffer.from(await file.arrayBuffer()));
  return dest;
}

function dataDir(projectId: string): string {
  return path.join(getWorkspacePath(projectId), "frontend", "data");
}

/** Write parsed sheets to frontend/data/<sheet>.json. Returns sheet count. */
export async function writeWorkspaceDataSheets(projectId: string, sheets: Sheet[]): Promise<number> {
  const dir = dataDir(projectId);
  await mkdir(dir, { recursive: true });
  for (const sheet of sheets) {
    const safe = sheet.name.replace(/[/\\]/g, "_");
    await writeFile(path.join(dir, `${safe}.json`), JSON.stringify(sheet.rows, null, 2));
  }
  return sheets.length;
}

/**
 * Re-parse a previously-saved upload and write its data files into the workspace.
 * Called by the create pipeline (9a) after createWorkspace, before the initial build.
 * No-op if the project has no saved data file.
 */
export async function writeWorkspaceDataFromFile(
  projectId: string,
  srcPath: string | null,
): Promise<number> {
  if (!srcPath || !existsSync(srcPath)) return 0;
  const text = await readFile(srcPath, "utf-8");
  const sheets = parseDataFile(path.basename(srcPath), text);
  if (!sheets.length) return 0;
  return writeWorkspaceDataSheets(projectId, sheets);
}

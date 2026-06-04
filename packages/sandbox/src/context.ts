import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { workspacePath } from "./config";
import { readManifest } from "./workspace";
import type { ArtifactType } from "@deverse/contracts";

// Port of workspace_tools.read_project_context — the workspace state an agent
// reads at the start of a session: the artifacts and each one's source files.

export interface ArtifactContext {
  id: string;
  type: ArtifactType;
  localPort: number;
  path: string;
  entryDir: string;
  files: string[];
}

export interface ProjectContext {
  artifacts: ArtifactContext[];
}

// Recursively list files under a dir (skips dot-dirs), paths relative to `base`.
function listSourceFiles(dir: string, base: string, out: string[]): void {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir).sort()) {
    if (entry.startsWith(".")) continue;
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      listSourceFiles(full, base, out);
    } else {
      out.push(path.relative(base, full));
    }
  }
}

export async function getProjectContext(projectId: string): Promise<ProjectContext> {
  const dir = workspacePath(projectId);
  const manifest = await readManifest(dir);

  const artifacts: ArtifactContext[] = manifest.artifacts.map((a) => {
    const entryDir = a.entryDir ?? `artifacts/${a.id}`;
    const srcDir = path.join(dir, entryDir, "src");
    const files: string[] = [];
    listSourceFiles(srcDir, path.join(dir, entryDir), files);
    return {
      id: a.id,
      type: a.type,
      localPort: a.localPort,
      path: a.path,
      entryDir,
      files,
    };
  });

  return { artifacts };
}

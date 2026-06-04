import path from "node:path";
import type { ArtifactType } from "@deverse/contracts";

// All configurable data at a high level (plan §6). Templates are EXTERNAL repos,
// cloned at runtime — never vendored — and overridable via env so forks can
// point at their own template org.

export const WORKSPACE_DIR = path.resolve(
  process.env.DEVERSE_WORKSPACE_DIR ?? "./.deverse-workspaces",
);

export const WORKSPACE_BASE_REPO =
  process.env.DEVERSE_WORKSPACE_BASE_REPO ??
  "https://github.com/DEVERSE-APPS/deverse_workspace_base";

// Per-artifact-type template repos (matches workspace_tools.ARTIFACT_TEMPLATE_REPOS).
export const ARTIFACT_TEMPLATE_REPOS: Record<ArtifactType, string> = {
  webapp:
    process.env.DEVERSE_ARTIFACT_REPO_WEBAPP ??
    "https://github.com/DEVERSE-APPS/artifact-web",
  slides:
    process.env.DEVERSE_ARTIFACT_REPO_SLIDES ??
    "https://github.com/DEVERSE-APPS/artifact-slides",
  dashboard:
    process.env.DEVERSE_ARTIFACT_REPO_DASHBOARD ??
    "https://github.com/DEVERSE-APPS/artifact-data-visualization",
  api:
    process.env.DEVERSE_ARTIFACT_REPO_API ??
    "https://github.com/DEVERSE-APPS/artifact-api",
};

// Port bases. router.ts binds 3000; api artifacts 3001+; Vite types 5173+.
export const ROUTER_PORT_START = 3000;
export const API_PORT_START = 3001;
export const VITE_PORT_START = 5173;

// Vite-served artifact types (the rest are headless apis).
export const VITE_TYPES = new Set<ArtifactType>(["webapp", "slides", "dashboard"]);

// kebab-case, no leading digit (matches _NAME_RE).
export const NAME_RE = /^[a-z][a-z0-9-]*$/;

// Files that may contain %% placeholders (relative to artifact root).
export const PLACEHOLDER_FILES = [
  "package.json",
  "vite.config.ts",
  "deverse.artifact.json",
  "tsconfig.json",
  "tsconfig.app.json",
  "index.html",
  "src/index.ts",
  "src/main.tsx",
];

/** Absolute workspace dir for a project. Matches the api's getWorkspacePath. */
export function workspacePath(projectId: string): string {
  return path.join(WORKSPACE_DIR, `project-${projectId}`);
}

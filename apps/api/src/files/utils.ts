import { mkdir, rename, writeFile, unlink } from "node:fs/promises";
import { realpathSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { env } from "../config/env";

// Port of apps/files/utils.py — path resolution, exclusion patterns, and
// language detection for the file system API.

// Folders/files excluded from the file tree (performance + security).
export const EXCLUDED_PATTERNS = [
  "node_modules",
  ".venv",
  "venv",
  "__pycache__",
  ".git",
  ".next",
  ".cache",
  ".pytest_cache",
  ".mypy_cache",
  "dist",
  "build",
  ".DS_Store",
  "Thumbs.db",
  "*.pyc",
  "*.pyo",
  ".env",
  ".env.local",
  "chat_images",
  "*.log",
  "*.sqlite3",
  "db.sqlite3",
];

// Map file extensions to Monaco Editor language IDs.
const LANGUAGE_MAP: Record<string, string> = {
  ".py": "python",
  ".pyi": "python",
  ".pyx": "python",
  ".js": "javascript",
  ".jsx": "javascriptreact",
  ".ts": "typescript",
  ".tsx": "typescriptreact",
  ".mjs": "javascript",
  ".cjs": "javascript",
  ".html": "html",
  ".htm": "html",
  ".css": "css",
  ".scss": "scss",
  ".sass": "scss",
  ".less": "less",
  ".json": "json",
  ".yaml": "yaml",
  ".yml": "yaml",
  ".xml": "xml",
  ".toml": "toml",
  ".md": "markdown",
  ".mdx": "markdown",
  ".txt": "plaintext",
  ".rst": "restructuredtext",
  ".env.example": "ini",
  ".gitignore": "ignore",
  ".dockerignore": "ignore",
  ".editorconfig": "ini",
  ".sh": "shell",
  ".bash": "shell",
  ".zsh": "shell",
  "Dockerfile": "dockerfile",
  ".dockerfile": "dockerfile",
  ".sql": "sql",
  ".graphql": "graphql",
  ".prisma": "prisma",
};

// Special filenames that map to a specific language.
const FILENAME_LANGUAGE_MAP: Record<string, string> = {
  Dockerfile: "dockerfile",
  Makefile: "makefile",
  Pipfile: "toml",
  "Pipfile.lock": "json",
  "package.json": "json",
  "tsconfig.json": "jsonc",
  "jsconfig.json": "jsonc",
  ".prettierrc": "json",
  ".eslintrc": "json",
  "requirements.txt": "pip-requirements",
  "pyproject.toml": "toml",
  "poetry.lock": "toml",
  "uv.lock": "toml",
};

// Maximum file size to read (5MB — matches Django).
export const MAX_FILE_SIZE = 5 * 1024 * 1024;

// UUID format guard (matches validate_project_id) before path construction.
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Absolute path to a project's workspace. Mirrors Django's `project-{id}`
 * naming, rooted at DEVERSE_WORKSPACE_DIR (config/env.ts).
 */
export function getWorkspacePath(projectId: string): string {
  if (!UUID_RE.test(projectId)) {
    throw new Error(`Invalid project id: ${projectId}`);
  }
  const base = path.resolve(env.DEVERSE_WORKSPACE_DIR);
  return path.join(base, `project-${projectId}`);
}

/**
 * Validate a path stays within the workspace (prevents directory traversal).
 * Resolves symlinks via realpath where the path exists; falls back to a
 * normalized prefix check for not-yet-created paths.
 */
export function isSafePath(workspacePath: string, requestedPath: string): boolean {
  try {
    let workspaceReal: string;
    try {
      workspaceReal = realpathSync(workspacePath);
    } catch {
      workspaceReal = path.resolve(workspacePath);
    }

    const target = path.isAbsolute(requestedPath)
      ? requestedPath
      : path.join(workspacePath, requestedPath);

    let full: string;
    try {
      full = realpathSync(target);
    } catch {
      // Path may not exist yet (create/write/rename) — resolve without symlinks.
      full = path.resolve(target);
    }

    return full === workspaceReal || full.startsWith(workspaceReal + path.sep);
  } catch {
    return false;
  }
}

function fnmatch(name: string, pattern: string): boolean {
  if (!pattern.includes("*")) return name === pattern;
  const re = new RegExp(
    "^" + pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$",
  );
  return re.test(name);
}

/** Whether a file/folder name should be excluded from the file tree. */
export function shouldExclude(name: string): boolean {
  const base = path.basename(name);
  return EXCLUDED_PATTERNS.some((p) => fnmatch(base, p) || base === p);
}

/** Detect the Monaco language ID for a file. */
export function detectLanguage(filepath: string): string {
  const filename = path.basename(filepath);
  if (filename in FILENAME_LANGUAGE_MAP) return FILENAME_LANGUAGE_MAP[filename]!;
  const ext = path.extname(filename).toLowerCase();
  return LANGUAGE_MAP[ext] ?? "plaintext";
}

/** Normalize a path: strip leading/trailing slashes, collapse doubles. */
export function normalizePath(p: string): string {
  if (!p || p === "/") return "";
  let out = p.replace(/^\/+|\/+$/g, "");
  while (out.includes("//")) out = out.replace(/\/\//g, "/");
  return out;
}

/** Crash-safe write: temp file in the same dir + atomic rename. */
export async function atomicWrite(
  filePath: string,
  content: string,
): Promise<void> {
  const dir = path.dirname(filePath);
  await mkdir(dir, { recursive: true });
  const tmp = path.join(dir, `.${randomUUID()}.tmp`);
  try {
    await writeFile(tmp, content, "utf-8");
    await rename(tmp, filePath);
  } catch (e) {
    try {
      await unlink(tmp);
    } catch {
      /* ignore */
    }
    throw e;
  }
}

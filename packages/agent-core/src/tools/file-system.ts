// Port of apps/agents/tools/file_system.py (feat/bun-monorepo).
// All 9 file-system tools: list_files, read_file, write_file, write_multiple_files,
// edit_file, multi_edit_file, search_files, read_multiple_files, view_file_outline.
//
// Path resolution + sandbox enforcement via resolvePath / isPathSafe from context.ts.
// view_file_outline: Python used ast; here we use regex (TS/TSX files, not Python).

import { tool } from "@langchain/core/tools";
import type { ToolRuntime } from "@langchain/core/tools";
import { z } from "zod";
import {
  existsSync, mkdirSync, readFileSync, readdirSync, statSync,
  createReadStream,
} from "node:fs";
import path from "node:path";
import readline from "node:readline";

import {
  type ProjectContext, resolvePath, isPathSafe,
  AgentToolResult, atomicWrite,
} from "../context.js";

type RT = ToolRuntime<unknown, ProjectContext>;

// ── Protected files (cannot overwrite) ───────────────────────────────────────
const PROTECTED_FILES = new Set(["__deverse_preload.js", "__deverse_preload.mjs"]);
const CONFIG_FILES    = new Set(["next.config.ts", "next.config.js", "next.config.mjs"]);

const EXCLUDED_DIRS = new Set([
  "node_modules", ".git", ".next", "dist", "build", ".output",
  "__pycache__", ".venv", "venv", ".env", ".pytest_cache",
  ".mypy_cache", ".ruff_cache", "htmlcov",
  ".idea", ".vscode",
]);

const MAX_READ_LINES = 2000;

// ── Path helper ───────────────────────────────────────────────────────────────

function resolveAndCheck(
  ctx: ProjectContext | undefined,
  relativePath: string,
): [string, AgentToolResult | null] {
  if (!ctx) {
    return [
      "",
      AgentToolResult.error(
        "No project context available. This is a configuration issue.",
        "NO_CONTEXT",
      ),
    ];
  }
  const abs = resolvePath(ctx, relativePath);
  if (!isPathSafe(ctx, abs)) {
    return [
      "",
      AgentToolResult.error(
        `Path '${relativePath}' is outside project workspace.`,
        "PATH_TRAVERSAL",
      ),
    ];
  }
  return [abs, null];
}

// ── list_files ────────────────────────────────────────────────────────────────

export const listFiles = tool(
  async (
    { path: relPath = ".", max_depth = 3 }: { path?: string; max_depth?: number },
    runtime: RT,
  ) => {
    const ctx = runtime?.context;
    const [absPath, err] = resolveAndCheck(ctx, relPath);
    if (err) return err.toString();
    if (!existsSync(absPath))
      return AgentToolResult.error(`Path '${relPath}' does not exist.`, "PATH_NOT_FOUND").toString();

    const depth = Math.max(1, Math.min(max_depth ?? 3, 5));
    const results: string[] = [];
    let totalItems = 0;
    const MAX_ITEMS = 500;

    function walk(dir: string, level: number) {
      if (totalItems >= MAX_ITEMS) return;
      const relRoot = path.relative(absPath, dir);
      if (level > depth) return;

      let entries: string[];
      try { entries = readdirSync(dir); } catch { return; }

      const dirs: string[] = [];
      const files: string[] = [];
      for (const e of entries) {
        if (statSync(path.join(dir, e)).isDirectory()) {
          if (!EXCLUDED_DIRS.has(e) && !e.endsWith(".egg-info")) dirs.push(e);
        } else {
          files.push(e);
        }
      }

      const indent = "  ".repeat(level);
      const label = level === 0 ? relPath.replace(/\/$/, "") : path.basename(dir);
      results.push(`${indent}${label}/`);
      totalItems++;

      const shownFiles = files.sort().slice(0, 30);
      for (const f of shownFiles) {
        if (totalItems >= MAX_ITEMS) break;
        results.push(`${indent}  ${f}`);
        totalItems++;
      }
      if (files.length > 30) { results.push(`${indent}  ... (${files.length - 30} more files)`); totalItems++; }
      for (const d of dirs.sort()) walk(path.join(dir, d), level + 1);
    }

    walk(absPath, 0);
    if (totalItems >= MAX_ITEMS) results.push(`\n... (output truncated at ${MAX_ITEMS} items)`);

    return AgentToolResult.ok(
      results.join("\n") + `\n\n📁 Listed ${totalItems} items (max_depth=${depth})`,
      { path: relPath, items: totalItems },
    ).toString();
  },
  {
    name: "list_files",
    description:
      "List files in a directory recursively. Excludes node_modules, .git, .next, dist, __pycache__, etc.",
    schema: z.object({
      path: z.string().default(".").describe("Relative path within the project"),
      max_depth: z.number().int().default(3).describe("Max depth (1-5)"),
    }),
  },
);

// ── read_file ─────────────────────────────────────────────────────────────────

export const readFile = tool(
  async (
    { path: relPath, offset = 0, limit = MAX_READ_LINES }: {
      path: string; offset?: number; limit?: number
    },
    runtime: RT,
  ) => {
    const ctx = runtime?.context;
    const [absPath, err] = resolveAndCheck(ctx, relPath);
    if (err) return err.toString();
    if (!existsSync(absPath))
      return AgentToolResult.error(`File '${relPath}' not found.`, "FILE_NOT_FOUND").toString();

    const lines = readFileSync(absPath, "utf-8").split("\n");
    const total = lines.length;
    if (offset >= total)
      return AgentToolResult.error(`Offset ${offset} is beyond end of file (${total} lines).`, "OFFSET_OUT_OF_RANGE").toString();

    const end = Math.min(offset + limit, total);
    const result: string[] = [];
    for (let i = offset; i < end; i++) {
      result.push(`${String(i + 1).padStart(4)} | ${lines[i]}`);
    }
    if (total > end) result.push(`... (remaining ${total - end} lines omitted)`);

    return AgentToolResult.ok(result.join("\n"), { path: relPath, total_lines: total }).toString();
  },
  {
    name: "read_file",
    description: "Read file content with line numbers.",
    schema: z.object({
      path: z.string().describe("Relative path to file"),
      offset: z.number().int().default(0).describe("Line offset to start reading"),
      limit: z.number().int().default(MAX_READ_LINES).describe("Max lines to read"),
    }),
  },
);

// ── write_file ────────────────────────────────────────────────────────────────

export const writeFile = tool(
  async (
    { path: relPath, content, try_reason, is_retry = false }: {
      path: string; content: string; try_reason: string; is_retry?: boolean
    },
    runtime: RT,
  ) => {
    void is_retry;
    if (!try_reason?.trim())
      return AgentToolResult.error("try_reason is REQUIRED.", "MISSING_TRY_REASON").toString();

    const ctx = runtime?.context;
    const [absPath, err] = resolveAndCheck(ctx, relPath);
    if (err) return err.toString();

    const fname = path.basename(absPath);
    if (PROTECTED_FILES.has(fname))
      return AgentToolResult.error(`Cannot modify '${fname}' — protected system file.`, "PROTECTED_FILE").toString();
    if (CONFIG_FILES.has(fname))
      return AgentToolResult.error(`Cannot overwrite '${fname}' with write_file — use edit_file for targeted changes.`, "USE_EDIT_INSTEAD").toString();

    atomicWrite(absPath, content);
    return AgentToolResult.ok(
      `Successfully wrote ${content.length} characters to '${relPath}'.`,
      { path: relPath, bytes_written: content.length },
    ).toString();
  },
  {
    name: "write_file",
    description: "Create or fully overwrite a file within the project workspace.",
    schema: z.object({
      path: z.string().describe("Relative path to file"),
      content: z.string().describe("Full content to write"),
      try_reason: z.string().describe("REQUIRED — brief reason, e.g. 'Creating User model'"),
      is_retry: z.boolean().default(false).optional(),
    }),
  },
);

// ── write_multiple_files ──────────────────────────────────────────────────────

const FileWriteSchema = z.object({
  path: z.string(),
  content: z.string(),
});

export const writeMultipleFiles = tool(
  async (
    { files, try_reason }: { files: z.infer<typeof FileWriteSchema>[]; try_reason: string },
    runtime: RT,
  ) => {
    if (!try_reason?.trim())
      return AgentToolResult.error("try_reason is REQUIRED.", "MISSING_TRY_REASON").toString();

    const ctx = runtime?.context;
    const ok: string[] = [];
    const errors: string[] = [];

    for (const fileInfo of files) {
      const [absPath, err] = resolveAndCheck(ctx, fileInfo.path);
      if (err) { errors.push(`❌ ${fileInfo.path}: ${err.error_message}`); continue; }
      try {
        atomicWrite(absPath, fileInfo.content);
        ok.push(`✓ ${fileInfo.path} (${fileInfo.content.length} chars)`);
      } catch (e) {
        errors.push(`❌ ${fileInfo.path}: ${String(e)}`);
      }
    }

    const output = `Wrote ${ok.length}/${files.length} files:\n${ok.join("\n")}` +
      (errors.length ? `\n\nErrors:\n${errors.join("\n")}` : "");
    return AgentToolResult.ok(output, { files_written: ok.length, files_failed: errors.length }).toString();
  },
  {
    name: "write_multiple_files",
    description: "Write multiple files in a single operation for better efficiency.",
    schema: z.object({
      files: z.array(FileWriteSchema).describe("List of {path, content} objects"),
      try_reason: z.string().describe("REQUIRED — brief reason"),
    }),
  },
);

// ── edit_file ─────────────────────────────────────────────────────────────────

function normalizeWS(text: string): string {
  return text.split("\n").map(l => l.trimEnd()).join("\n");
}

export const editFile = tool(
  async (
    { path: relPath, new_string, start_line, end_line, try_reason, old_string, replace_all = false, is_retry = false }: {
      path: string; new_string: string; start_line: number; end_line: number;
      try_reason: string; old_string?: string; replace_all?: boolean; is_retry?: boolean;
    },
    runtime: RT,
  ) => {
    void is_retry;
    if (!try_reason?.trim())
      return AgentToolResult.error("try_reason is REQUIRED.", "MISSING_TRY_REASON").toString();

    const ctx = runtime?.context;
    const [absPath, err] = resolveAndCheck(ctx, relPath);
    if (err) return err.toString();

    const fname = path.basename(absPath);
    if (PROTECTED_FILES.has(fname))
      return AgentToolResult.error(`Cannot modify '${fname}' — protected system file.`, "PROTECTED_FILE").toString();
    if (!existsSync(absPath))
      return AgentToolResult.error(`File '${relPath}' not found.`, "FILE_NOT_FOUND").toString();

    let lines = readFileSync(absPath, "utf-8").split("\n");
    const total = lines.length;

    // MODE 1: Line-based replacement (no old_string)
    if (old_string === undefined || old_string === null) {
      if (start_line < 1 || end_line > total || start_line > end_line)
        return AgentToolResult.error(`Invalid line range. File has ${total} lines.`, "INVALID_LINE_RANGE").toString();

      const newContent = new_string.endsWith("\n") ? new_string : new_string + "\n";
      lines = [...lines.slice(0, start_line - 1), newContent, ...lines.slice(end_line)];
      atomicWrite(absPath, lines.join("\n"));
      return AgentToolResult.ok(`Successfully replaced lines ${start_line}-${end_line} in '${relPath}'.`, { path: relPath }).toString();
    }

    // MODE 2: String matching
    const content = lines.join("\n");
    const contentNorm = normalizeWS(content);
    const oldNorm = normalizeWS(old_string);

    if (!contentNorm.includes(oldNorm)) {
      const first50 = old_string.split("\n")[0]!.trim().slice(0, 50);
      return AgentToolResult.error(
        `'old_string' not found in file.\n\nLooking for: "${first50}..."\n\nTIPS:\n1. Re-read the file first\n2. Use line-based edit without old_string\n3. Use write_file for small files`,
        "OLD_STRING_NOT_FOUND",
      ).toString();
    }

    let newContent: string;
    if (content.includes(old_string)) {
      newContent = replace_all ? content.replaceAll(old_string, new_string) : content.replace(old_string, new_string);
    } else {
      newContent = replace_all ? contentNorm.replaceAll(oldNorm, new_string) : contentNorm.replace(oldNorm, new_string);
    }

    atomicWrite(absPath, newContent);
    return AgentToolResult.ok(
      `Successfully replaced ${replace_all ? "all occurrences" : "first occurrence"} in '${relPath}'.`,
      { path: relPath },
    ).toString();
  },
  {
    name: "edit_file",
    description: "Replace lines or match text in a file.",
    schema: z.object({
      path: z.string(),
      new_string: z.string().describe("REQUIRED — replacement content"),
      start_line: z.number().int().describe("REQUIRED — starting line (1-indexed)"),
      end_line: z.number().int().describe("REQUIRED — ending line (inclusive)"),
      try_reason: z.string().describe("REQUIRED — brief reason"),
      old_string: z.string().optional().describe("Optional — text to match before replacing"),
      replace_all: z.boolean().default(false).optional(),
      is_retry: z.boolean().default(false).optional(),
    }),
  },
);

// ── multi_edit_file ───────────────────────────────────────────────────────────

const FileEditSchema = z.object({
  new_string: z.string(),
  start_line: z.number().int(),
  end_line: z.number().int(),
  old_string: z.string().optional(),
});

export const multiEditFile = tool(
  async (
    { path: relPath, edits, try_reason, is_retry = false }: {
      path: string; edits: z.infer<typeof FileEditSchema>[]; try_reason: string; is_retry?: boolean;
    },
    runtime: RT,
  ) => {
    void is_retry;
    if (!try_reason?.trim())
      return AgentToolResult.error("try_reason is REQUIRED.", "MISSING_TRY_REASON").toString();
    if (!edits?.length)
      return AgentToolResult.error("No edits provided.", "NO_EDITS").toString();

    const ctx = runtime?.context;
    const [absPath, err] = resolveAndCheck(ctx, relPath);
    if (err) return err.toString();
    if (!existsSync(absPath))
      return AgentToolResult.error(`File '${relPath}' not found.`, "FILE_NOT_FOUND").toString();

    let lines = readFileSync(absPath, "utf-8").split("\n");
    const sortedEdits = [...edits].sort((a, b) => b.start_line - a.start_line);

    for (let i = 0; i < sortedEdits.length; i++) {
      const edit = sortedEdits[i]!;
      if (edit.start_line < 1 || edit.end_line > lines.length || edit.start_line > edit.end_line)
        return AgentToolResult.error(
          `Edit #${i + 1} has invalid line range ${edit.start_line}-${edit.end_line}. File has ${lines.length} lines.`,
          "INVALID_LINE_RANGE",
        ).toString();

      const ns = edit.new_string.endsWith("\n") ? edit.new_string : edit.new_string + "\n";
      lines = [...lines.slice(0, edit.start_line - 1), ns, ...lines.slice(edit.end_line)];
    }

    atomicWrite(absPath, lines.join("\n"));
    return AgentToolResult.ok(`Successfully applied ${edits.length} edits to '${relPath}'.`, { path: relPath, edits_applied: edits.length }).toString();
  },
  {
    name: "multi_edit_file",
    description: "Perform multiple line-based edits to a single file in one call.",
    schema: z.object({
      path: z.string(),
      edits: z.array(FileEditSchema).describe(
        "List of edits, each with new_string + start_line + end_line (all required)",
      ),
      try_reason: z.string(),
      is_retry: z.boolean().default(false).optional(),
    }),
  },
);

// ── search_files ──────────────────────────────────────────────────────────────

export const searchFiles = tool(
  async ({ pattern, path: relPath = "." }: { pattern: string; path?: string }, runtime: RT) => {
    const ctx = runtime?.context;
    const [absPath, err] = resolveAndCheck(ctx, relPath);
    if (err) return err.toString();

    const searchExclude = new Set(["node_modules", ".git", ".next", "__pycache__", ".venv", "venv", "dist"]);
    const regex = new RegExp(pattern);
    const matches: string[] = [];

    function walkSearch(dir: string) {
      if (matches.length > 20) return;
      let entries: string[];
      try { entries = readdirSync(dir); } catch { return; }
      for (const e of entries) {
        if (matches.length > 20) break;
        const full = path.join(dir, e);
        const stat = statSync(full);
        if (stat.isDirectory()) {
          if (!searchExclude.has(e)) walkSearch(full);
        } else {
          try {
            const content = readFileSync(full, "utf-8");
            const fileLines = content.split("\n");
            for (let i = 0; i < fileLines.length; i++) {
              if (regex.test(fileLines[i]!)) {
                const rel = ctx ? path.relative(absPath, full) : full;
                matches.push(`${rel}:${i + 1}: ${fileLines[i]!.trim().slice(0, 100)}`);
                if (matches.length > 20) break;
              }
            }
          } catch { /* skip unreadable */ }
        }
      }
    }

    walkSearch(absPath);
    if (!matches.length) return AgentToolResult.ok("No matches found.", { matches: 0 }).toString();
    return AgentToolResult.ok(matches.join("\n"), { matches: matches.length }).toString();
  },
  {
    name: "search_files",
    description: "Grep-like search for a regex pattern in files.",
    schema: z.object({
      pattern: z.string().describe("Regex pattern to search for"),
      path: z.string().default(".").optional().describe("Directory to search (default: project root)"),
    }),
  },
);

// ── read_multiple_files ───────────────────────────────────────────────────────

export const readMultipleFiles = tool(
  async ({ paths }: { paths: string[] }, runtime: RT) => {
    const ctx = runtime?.context;
    const results: string[] = [];
    const errors: string[] = [];

    for (const relPath of paths.slice(0, 5)) {
      const [absPath, err] = resolveAndCheck(ctx, relPath);
      if (err) { errors.push(relPath); results.push(`## ${relPath}\n${err.error_message}`); continue; }
      if (!existsSync(absPath)) { errors.push(relPath); results.push(`## ${relPath}\nFile not found.`); continue; }
      let content = readFileSync(absPath, "utf-8");
      if (content.length > 2000) content = content.slice(0, 2000) + "\n... (truncated)";
      results.push(`## ${relPath}\n\`\`\`\n${content}\n\`\`\``);
    }

    const output = results.join("\n\n");
    return AgentToolResult.ok(
      output,
      { files_read: paths.length - errors.length, files_failed: errors.length },
    ).toString();
  },
  {
    name: "read_multiple_files",
    description: "Read up to 5 files at once and return combined content.",
    schema: z.object({
      paths: z.array(z.string()).describe("List of relative paths to read"),
    }),
  },
);

// ── view_file_outline ─────────────────────────────────────────────────────────
// ⚠️ Python used ast (Python-only). Ported to regex for TS/TSX/JS files.

export const viewFileOutline = tool(
  async ({ path: relPath }: { path: string }, runtime: RT) => {
    const ctx = runtime?.context;
    const [absPath, err] = resolveAndCheck(ctx, relPath);
    if (err) return err.toString();
    if (!existsSync(absPath))
      return AgentToolResult.error(`File '${relPath}' not found.`, "FILE_NOT_FOUND").toString();

    const ext = path.extname(relPath).toLowerCase();
    const supported = [".ts", ".tsx", ".js", ".jsx", ".py"];
    if (!supported.includes(ext))
      return AgentToolResult.error(
        `view_file_outline supports: ${supported.join(", ")}`,
        "INVALID_FILE_TYPE",
      ).toString();

    const src = readFileSync(absPath, "utf-8");
    const lines = src.split("\n");
    const outline: string[] = [];

    // Match class/function/interface/type declarations
    const declRe = /^(?:export\s+)?(?:default\s+)?(?:abstract\s+)?(class|function|interface|type|const|async\s+function)\s+(\w+)/;
    lines.forEach((line, i) => {
      const m = line.match(declRe);
      if (m) outline.push(`${m[1]} ${m[2]} (line ${i + 1})`);
    });

    if (!outline.length) return AgentToolResult.ok(`No declarations found in ${relPath}.`).toString();
    return AgentToolResult.ok(`# Outline of ${relPath}\n\n${outline.join("\n")}`, { items: outline.length }).toString();
  },
  {
    name: "view_file_outline",
    description: "Get an outline of a file showing classes, functions, and interfaces.",
    schema: z.object({
      path: z.string().describe("Relative path to a TS/TSX/JS/JSX/PY file"),
    }),
  },
);

// ── exports ───────────────────────────────────────────────────────────────────

export const FILESYSTEM_TOOLS = [
  listFiles, readFile, writeFile, writeMultipleFiles,
  editFile, multiEditFile, searchFiles, readMultipleFiles, viewFileOutline,
];

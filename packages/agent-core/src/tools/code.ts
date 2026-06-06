// Port of apps/agents/tools/code_tools.py (feat/bun-monorepo).
// run_bash: executes commands inside the project workspace via the Sandbox seam.
// Python used PodmanService.exec_command; new repo uses SubprocessSandbox.exec().

import { tool } from "@langchain/core/tools";
import type { ToolRuntime } from "@langchain/core/tools";
import { z } from "zod";
import { createSandbox } from "@deverse/sandbox";
import type { ProjectContext } from "../context.js";
import { AgentToolResult } from "../context.js";

type RT = ToolRuntime<unknown, ProjectContext>;

// Lazy singleton sandbox instance
let _sandbox: ReturnType<typeof createSandbox> | null = null;
function getSandbox() {
  if (!_sandbox) _sandbox = createSandbox();
  return _sandbox;
}

// ── Error parsing (port of _parse_build_errors) ───────────────────────────────

function parseNextJsErrors(output: string): string {
  const errorPat = /(\.\/.+?):(\d+):(\d+)\n\s*(?:Type error|Error): ([^\n]+)/g;
  const matches: Array<{ file: string; line: string; msg: string }> = [];
  let m: RegExpExecArray | null;
  while ((m = errorPat.exec(output)) !== null) {
    matches.push({ file: m[1]!, line: m[2]!, msg: m[4]!.slice(0, 100) });
  }
  if (!matches.length) return smartTruncate(output);

  const byFile = new Map<string, Array<{ line: string; msg: string }>>();
  for (const e of matches) {
    if (!byFile.has(e.file)) byFile.set(e.file, []);
    byFile.get(e.file)!.push({ line: e.line, msg: e.msg });
  }

  let summary = `Build failed with ${matches.length} errors in ${byFile.size} files:\n\n`;
  for (const [file, errs] of Array.from(byFile.entries()).slice(0, 10)) {
    summary += `📁 ${file} (${errs.length} errors)\n`;
    for (const e of errs.slice(0, 5)) summary += `  L${e.line}: ${e.msg}\n`;
    if (errs.length > 5) summary += `  ... and ${errs.length - 5} more\n`;
    summary += "\n";
  }
  summary += "💡 Use read_file() to see file content, then fix all errors in one edit_file() call.";
  return summary;
}

function smartTruncate(output: string, max = 5000): string {
  if (output.length <= max) return output;
  const head = output.slice(0, Math.floor(max * 2 / 3));
  const remaining = output.slice(head.length);
  const errorCount = (remaining.match(/error/gi) ?? []).length;
  return head + `\n\n... [OUTPUT TRUNCATED — ${remaining.length} chars, ~${errorCount} more errors]\n💡 Errors shown above are usually enough.`;
}

function parseBuildErrors(stdout: string, stderr: string, command: string): string {
  const combined = stdout + "\n" + stderr;
  if (command.includes("bun run build") || command.includes("next build")) return parseNextJsErrors(combined);
  return smartTruncate(combined);
}

// ── run_bash ──────────────────────────────────────────────────────────────────

export const runBash = tool(
  async (
    { command, try_reason, timeout = 120, is_retry = false }: {
      command: string; try_reason: string; target?: string; timeout?: number; is_retry?: boolean;
    },
    runtime: RT,
  ) => {
    void is_retry;
    if (!try_reason?.trim())
      return AgentToolResult.error("try_reason is REQUIRED.", "MISSING_TRY_REASON").toString();

    const ctx = runtime?.context;
    if (!ctx)
      return AgentToolResult.error("No project context available.", "NO_CONTEXT").toString();

    try {
      const sandbox = getSandbox();
      // Execute via sandbox (SubprocessSandbox or cloud driver)
      // cmd: use ["sh", "-c", command] to match the Python implementation
      const result = await Promise.race([
        sandbox.exec(ctx.project_id, ["sh", "-c", command]),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error(`Command timed out after ${timeout}s`)), timeout * 1000),
        ),
      ]);

      if (result.code === 0) {
        const out = result.stdout;
        if (!out.trim()) return AgentToolResult.ok("✓ Command succeeded (exit 0, no output)", { exit_code: 0 }).toString();
        return AgentToolResult.ok(out.length > 5000 ? out.slice(0, 5000) + "\n...[Output Truncated]..." : out, { exit_code: 0 }).toString();
      } else {
        const parsed = parseBuildErrors(result.stdout, result.stderr, command);
        return AgentToolResult.error(`Command failed (exit ${result.code})\n${parsed}`, "COMMAND_FAILED").toString();
      }
    } catch (e) {
      return AgentToolResult.error(`Error executing command: ${String(e)}`, "EXEC_ERROR").toString();
    }
  },
  {
    name: "run_bash",
    description:
      "Execute a bash command inside the project workspace. " +
      "Use for installing deps (bun add), running build (bun run build), etc.",
    schema: z.object({
      command: z.string().describe("Command to execute"),
      try_reason: z.string().describe("REQUIRED — brief reason for this command"),
      target: z.string().default("backend").optional().describe("'backend' or 'frontend' (hint; ignored in subprocess mode)"),
      timeout: z.number().int().default(120).optional().describe("Max seconds to wait"),
      is_retry: z.boolean().default(false).optional(),
    }),
  },
);

export const CODE_TOOLS = [runBash];

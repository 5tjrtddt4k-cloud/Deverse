// Port of apps/agents/tools/workspace_tools.py (feat/bun-monorepo).
// scaffold_artifact + read_project_context.
// NEW ARCH: Delegates to the Sandbox seam (SubprocessSandbox) instead of Podman.
// Canvas frame creation + CANVAS_FRAME_ADDED remain in apps/api (Phase 5 seam).

import { tool } from "@langchain/core/tools";
import type { ToolRuntime } from "@langchain/core/tools";
import { z } from "zod";
import { createSandbox, getProjectContext as sandboxGetProjectContext } from "@deverse/sandbox";
import type { ArtifactType } from "@deverse/contracts";

import { type ProjectContext, AgentToolResult } from "../context.js";

type RT = ToolRuntime<unknown, ProjectContext>;

let _sandbox: ReturnType<typeof createSandbox> | null = null;
function getSandbox() {
  if (!_sandbox) _sandbox = createSandbox();
  return _sandbox;
}

const VALID_TYPES: ArtifactType[] = ["webapp", "api", "dashboard", "slides"];
const NAME_RE = /^[a-z][a-z0-9-]*$/;

// ── scaffold_artifact ─────────────────────────────────────────────────────────

export const scaffoldArtifact = tool(
  async (
    { artifact_type, name }: { artifact_type: string; name: string },
    runtime: RT,
  ) => {
    const ctx = runtime?.context;
    if (!ctx) return AgentToolResult.error("No project context available.", "NO_CONTEXT").toString();

    if (ctx.stack_type !== "bun_monorepo")
      return AgentToolResult.error(
        `scaffold_artifact is only for bun_monorepo projects (got stack_type=${ctx.stack_type}).`,
        "WRONG_STACK",
      ).toString();

    const type = artifact_type.trim().toLowerCase() as ArtifactType;
    const safeName = name.trim().toLowerCase();

    if (!VALID_TYPES.includes(type))
      return AgentToolResult.error(
        `Unknown artifact_type '${type}'. Choose from: ${VALID_TYPES.join(", ")}`,
        "INVALID_TYPE",
      ).toString();

    if (!NAME_RE.test(safeName))
      return AgentToolResult.error(
        `Invalid artifact name '${safeName}'. Use lowercase letters, digits, hyphens. Must start with a letter.`,
        "INVALID_NAME",
      ).toString();

    try {
      const sandbox = getSandbox();
      const result = await sandbox.scaffoldArtifact(ctx.project_id, type, safeName);

      // Publish CANVAS_FRAME_ADDED via publish_fn (same seam as Python)
      if (ctx.publish_fn && type !== "api") {
        ctx.publish_fn({
          type: "CANVAS_FRAME_ADDED",
          _sse_event: "CANVAS_FRAME_ADDED",
          data: {
            artifact_id: result.id,
            artifact_url: `${result.basePath}`,
            name: `${type.charAt(0).toUpperCase() + type.slice(1)} — ${safeName}`,
          },
        });
      }

      return AgentToolResult.ok(
        `✅ Artifact '${safeName}' (${type}) scaffolded successfully.\n` +
        `  Port:      ${result.port}\n` +
        `  Base path: ${result.basePath}\n` +
        `  Source:    artifacts/${safeName}/src/\n\n` +
        `Dev server starting — edit files in artifacts/${safeName}/src/ and they'll hot-reload.`,
      ).toString();
    } catch (e) {
      return AgentToolResult.error(`Failed to scaffold artifact: ${String(e)}`, "SCAFFOLD_FAILED").toString();
    }
  },
  {
    name: "scaffold_artifact",
    description:
      "Create a new artifact inside the bun monorepo workspace. " +
      "Clones the template, installs deps, starts the dev server, and registers in deverse.json.",
    schema: z.object({
      artifact_type: z.string().describe("One of: webapp, slides, dashboard, api"),
      name: z.string().describe("Kebab-case identifier, e.g. 'main-app', 'revenue-dashboard'"),
    }),
  },
);

// ── read_project_context ──────────────────────────────────────────────────────

export const readProjectContext = tool(
  async (_args: Record<string, never>, runtime: RT) => {
    const ctx = runtime?.context;
    if (!ctx) return AgentToolResult.error("No project context.", "NO_CONTEXT").toString();

    try {
      const state = await sandboxGetProjectContext(ctx.project_id);

      if (!state.artifacts.length)
        return AgentToolResult.ok(
          "Workspace has no artifacts yet.\nUse scaffold_artifact() to create the first one.",
        ).toString();

      const lines = [`Workspace has ${state.artifacts.length} artifact(s):\n`];
      for (const a of state.artifacts) {
        lines.push(`── ${a.id} (${a.type})`);
        lines.push(`   Path:    ${a.path}`);
        lines.push(`   Port:    ${a.localPort}`);
        lines.push(`   Source:  ${a.entryDir}/src/`);
        if (a.files.length) {
          lines.push("   Files:");
          for (const f of a.files.slice(0, 30)) lines.push(`     ${f}`);
          if (a.files.length > 30) lines.push(`     ... and ${a.files.length - 30} more`);
        }
        lines.push("");
      }

      return AgentToolResult.ok(lines.join("\n")).toString();
    } catch (e) {
      return AgentToolResult.error(`Error reading project context: ${String(e)}`, "READ_ERROR").toString();
    }
  },
  {
    name: "read_project_context",
    description:
      "Read the current workspace state: artifacts, their types, ports, and source files. " +
      "Call at the start of every session.",
    schema: z.object({}),
  },
);

export const WORKSPACE_TOOLS = [scaffoldArtifact, readProjectContext];

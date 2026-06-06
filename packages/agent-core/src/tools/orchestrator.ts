// Port of apps/agents/tools/orchestrator_tool.py (feat/bun-monorepo).
// invoke_planning_agent, spawn_phase_executor, concurrent_phase_executor, get_project_structure.
// Also: _getAgentConfig, _invokeAgent helpers.
//
// Multi-agent pattern: each sub-agent is created via createAgent (NOT a StateGraph).
// Agents-as-tools: spawn the sub-agent synchronously (await .invoke), then return the result.
// HITL: if .invoke returns {__interrupt__:[...]}, re-interrupt() to bubble up to the orchestrator.
// concurrent_phase_executor uses Promise.all (JS event loop is already concurrent).

import { tool } from "@langchain/core/tools";
import type { ToolRuntime } from "@langchain/core/tools";
import { z } from "zod";
import { HumanMessage, type AIMessage, type ToolMessage } from "@langchain/core/messages";
import { interrupt, Command, GraphInterrupt } from "@langchain/langgraph";
import {
  existsSync, readFileSync, mkdirSync, writeFileSync, readdirSync, statSync,
} from "node:fs";
import path from "node:path";

import {
  type ProjectContext,
  AgentToolResult, ToolStatus,
  resolvePath,
} from "../context.js";
import {
  modelCircuitBreaker, CircuitOpenError, wrapModelError,
  TransientModelError, RateLimitError, AuthenticationError, ServiceUnavailableError,
  exponentialBackoff, getRetryAfterDelay,
} from "../runtime/retry.js";
import { FILESYSTEM_TOOLS } from "./file-system.js";
import { TASK_TOOLS, updateTaskStatus } from "./task.js";
import { CODE_TOOLS } from "./code.js";
import { WORKSPACE_TOOLS, scaffoldArtifact, readProjectContext } from "./workspace.js";
import { think } from "./common.js";

type RT = ToolRuntime<unknown, ProjectContext>;

// Lazy imports for builders (avoid circular deps at module load)
async function getBuilderAgent(
  agentType: string,
  projectType: string,
  stackType?: string | null,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<any> {
  const { createPlannerAgent, createWebBuilder, createApiBuilder,
    createDashboardBuilder, createSlidesBuilder, createCoderAgent,
    createBackendAgent, createFrontendAgent } = await import("../graph/builders.js");
  // Cast to ProjectType — the factory's resolvePrompt gracefully falls back for unknown types
  const pt = projectType as import("../prompt-resolver.js").ProjectType;
  const st = stackType ?? undefined;
  switch (agentType.toLowerCase()) {
    case "planner": return createPlannerAgent(pt, st);
    case "web_builder": return createWebBuilder(pt, st);
    case "api_builder": return createApiBuilder(pt, st);
    case "dashboard_builder": return createDashboardBuilder(pt, st);
    case "slides_builder": return createSlidesBuilder(pt, st);
    case "coder": return createCoderAgent(pt, st);
    case "backend": return createBackendAgent(pt, st);
    case "frontend": return createFrontendAgent(pt, st);
    default: throw new Error(`Unknown agent_type '${agentType}'`);
  }
}

// ── _getAgentConfig ───────────────────────────────────────────────────────────

type AgentConfig = {
  configurable: { thread_id: string; project_id: string; resume_answer?: string; [k: string]: unknown };
  recursion_limit: number;
  tags: string[];
};

function getAgentConfig(
  ctx: ProjectContext,
  agentType: string,
  recursionLimit = 300,
): [AgentConfig, ProjectContext] {
  const projectId = ctx.project_id;
  const threadId = `${agentType}-${projectId}`;

  // Clone context with new thread_id (JS equivalent of dataclasses.replace)
  const ctx2: ProjectContext = { ...ctx, thread_id: threadId };

  const config: AgentConfig = {
    configurable: { thread_id: threadId, project_id: projectId },
    recursion_limit: recursionLimit,
    tags: [`thread_id:${threadId}`],
  };

  if (ctx2.resume_answer) config.configurable.resume_answer = ctx2.resume_answer;

  // Publish AGENT_CONTEXT event
  const ev = {
    type: "AGENT_CONTEXT", _sse_event: "AGENT_CONTEXT",
    agent_type: agentType, project_id: ctx.project_id, user_id: ctx.user_id,
    workspace_path: ctx.workspace_path, backend_path: ctx.backend_path,
    frontend_path: ctx.frontend_path, artifacts_path: ctx.artifacts_path,
    pod_name: ctx.pod_name, backend_container: ctx.backend_container,
    frontend_container: ctx.frontend_container, backend_port: ctx.backend_port,
    frontend_port: ctx.frontend_port, source_thread: threadId,
  };
  if (ctx.publish_fn) ctx.publish_fn(ev);

  return [config, ctx2];
}

// ── _extractSummaryText ───────────────────────────────────────────────────────

function extractSummaryText(content: string): string {
  if (!content) return "Task completed.";
  let s = String(content);

  // Handle "[{'type':'text','text':'...'}]" string representation
  if (s.startsWith("[{'type':") || s.startsWith('[{"type":')) {
    try {
      const parsed = JSON.parse(s.replace(/'/g, '"'));
      if (Array.isArray(parsed) && parsed.length && typeof parsed[0] === "object") {
        s = (parsed[0] as Record<string, string>).text ?? (parsed[0] as Record<string, string>).content ?? s;
      }
    } catch { /* ignore */ }
  }

  return s.length > 2000 ? s.slice(0, 2000) + "... (truncated)" : s;
}

// ── _invokeAgent ──────────────────────────────────────────────────────────────

async function invokeAgent(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  agent: any,
  message: string | Array<Record<string, unknown>>,
  config: AgentConfig,
  contextObj: ProjectContext,
  maxRetries = 5,
): Promise<string | AgentToolResult> {
  // Circuit breaker
  if (!modelCircuitBreaker.canProceed()) {
    throw new CircuitOpenError(
      `Model API circuit breaker is open (${modelCircuitBreaker.failures} failures).`,
    );
  }

  const configurable = config.configurable;
  const resumeAnswer = configurable.resume_answer;
  if (resumeAnswer) delete configurable.resume_answer;

  // ── RESUME PATH ──────────────────────────────────────────────────────────
  if (resumeAnswer) {
    try {
      const result = await agent.invoke(
        new Command({ resume: resumeAnswer }),
        { configurable, context: contextObj },
      );
      return extractResult(result);
    } catch (e) {
      if (e instanceof GraphInterrupt) throw e;
      throw e;
    }
  }

  // ── NORMAL PATH (with retries) ───────────────────────────────────────────
  let lastError: unknown = null;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    if (attempt > 0) {
      const retryAfter = lastError ? getRetryAfterDelay(lastError) : null;
      const delay = retryAfter != null
        ? Math.min(retryAfter, 120) * 1000
        : exponentialBackoff(attempt - 1, 1.0, 60.0, true) * 1000;
      await new Promise(r => setTimeout(r, delay));
    }

    try {
      // HumanMessage accepts string or content blocks (multimodal).
      // Cast via `any` since the message content type is provider-specific.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const humanMsg = new HumanMessage(message as any);
      const result = await agent.invoke(
        { messages: [humanMsg] },
        { configurable, context: contextObj },
      );

      // Handle interrupt (clarification bubbling)
      if (result && typeof result === "object" && "__interrupt__" in result) {
        const interruptInfo = (result as Record<string, unknown>).__interrupt__;
        if (Array.isArray(interruptInfo) && interruptInfo.length) {
          const interruptData = (interruptInfo[0] as { value: Record<string, unknown> }).value;
          if (interruptData?.type === "clarification") {
            // Re-interrupt to bubble up to the orchestrator graph
            const userAnswer = interrupt(interruptData);
            if (userAnswer) {
              // Forward answer to sub-agent
              const resumed = await agent.invoke(
                new Command({ resume: userAnswer }),
                { configurable, context: contextObj },
              );
              // Check if sub-agent asked another question
              if (resumed && typeof resumed === "object" && "__interrupt__" in resumed) {
                const newInfo = (resumed as Record<string, unknown>).__interrupt__;
                if (Array.isArray(newInfo) && newInfo.length) {
                  const newData = (newInfo[0] as { value: Record<string, unknown> }).value;
                  if (newData?.type === "clarification") interrupt(newData);
                }
              }
              return extractResult(resumed);
            }
          }
        }
      }

      return extractResult(result);
    } catch (e) {
      if (e instanceof GraphInterrupt) throw e; // Let HITL propagate

      const err = e instanceof Error ? e : new Error(String(e));
      const wrapped = wrapModelError(err);
      lastError = e;

      if (err.message.toLowerCase().includes("model output must contain")) {
        continue; // retry
      }

      if (wrapped instanceof TransientModelError) {
        modelCircuitBreaker.recordFailure();
        continue;
      }

      // Non-transient — classify and return error
      let code = "AGENT_EXEC_ERROR";
      if (wrapped instanceof AuthenticationError) code = "AUTH_ERROR";
      else if (wrapped instanceof RateLimitError) code = "RATE_LIMIT";
      else if (wrapped instanceof ServiceUnavailableError) code = "SERVICE_UNAVAILABLE";

      return AgentToolResult.error(`Error during agent execution: ${err.message}`, code);
    }
  }

  return "Agent completed task after retries.";
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function extractResult(result: unknown): string | AgentToolResult {
  if (result == null) return "Agent completed task.";

  const messages: unknown[] = [];
  if (typeof result === "object" && result !== null) {
    if ("messages" in result) messages.push(...((result as { messages: unknown[] }).messages));
  }
  if (!messages.length) return "Agent completed task.";

  let lastAiContent = "";
  let currentToolContent = "";
  let malformedDetected = false;
  let modelFailed = false;

  for (const msg of messages) {
    if (!msg || typeof msg !== "object") continue;
    const m = msg as { _getType?: () => string; content?: unknown; response_metadata?: Record<string, unknown>; tool_calls?: unknown[] };

    const type = m._getType?.() ?? "";
    const contentStr = typeof m.content === "string" ? m.content : String(m.content ?? "");

    if (type === "ai") {
      const finishReason = (m.response_metadata?.finish_reason as string) ?? "";
      if (finishReason === "MALFORMED_FUNCTION_CALL") malformedDetected = true;
      if (contentStr.includes("Model call failed") || contentStr.includes("503") || contentStr.includes("UNAVAILABLE")) modelFailed = true;
      if (contentStr.toLowerCase().includes("rate limit") || contentStr.includes("429") || contentStr.toLowerCase().includes("quota")) {
        modelCircuitBreaker.recordFailure();
        modelFailed = true;
      }
      if (!lastAiContent && contentStr.length > 10) {
        const skip50 = contentStr.slice(0, 50);
        if (!["REQUIREMENTS:", "BUILD THE", "TASK:", "STEP 1:"].some(s => skip50.includes(s))) {
          lastAiContent = contentStr;
        }
      }
    }
    if (type === "tool" && !currentToolContent && contentStr) {
      currentToolContent = contentStr;
    }
  }

  if (modelFailed)
    return AgentToolResult.error("Model returned soft failure", "MODEL_FAILURE", ToolStatus.RETRY);

  if (malformedDetected && !lastAiContent && !currentToolContent)
    return "Agent completed task (malformed response).";

  if (lastAiContent) {
    modelCircuitBreaker.recordSuccess();
    return extractSummaryText(lastAiContent);
  }
  if (currentToolContent) {
    modelCircuitBreaker.recordSuccess();
    if (currentToolContent.includes("Successfully wrote")) return currentToolContent;
    return extractSummaryText(`Task completed. Last action: ${currentToolContent.slice(0, 300)}`);
  }
  return "Agent completed task.";
}

// ── get_project_structure ─────────────────────────────────────────────────────

export const getProjectStructure = tool(
  async (_args: Record<string, never>, runtime: RT) => {
    const ctx = runtime?.context;
    if (!ctx) return AgentToolResult.error("No project context.", "NO_CONTEXT").toString();
    const root = ctx.workspace_path;
    if (!existsSync(root)) return AgentToolResult.error("Project workspace does not exist.", "WORKSPACE_NOT_FOUND").toString();

    const lines: string[] = [];
    function walk(dir: string, level: number) {
      if (level > 2) return;
      const indent = "    ".repeat(level);
      lines.push(`${indent}${path.basename(dir)}/`);
      let entries: string[];
      try { entries = readdirSync(dir); } catch { return; }
      for (const e of entries.slice(0, 5)) {
        const full = path.join(dir, e);
        if (statSync(full).isDirectory()) walk(full, level + 1);
        else lines.push(`${indent}    ${e}`);
      }
    }
    walk(root, 0);
    return AgentToolResult.ok(lines.join("\n"), { workspace_path: root }).toString();
  },
  { name: "get_project_structure", description: "Get top-level directory structure of the workspace.", schema: z.object({}) },
);

// ── _readTasksContent ─────────────────────────────────────────────────────────

function readTasksContent(ctx: ProjectContext): string {
  const tasksPath = path.join(ctx.workspace_path, "deverse_artifacts", "tasks.md");
  if (!existsSync(tasksPath)) return "";
  try {
    const content = readFileSync(tasksPath, "utf-8");
    return content.length > 2000 ? content.slice(0, 2000) + "\n... (truncated)" : content;
  } catch { return ""; }
}

// ── invoke_planning_agent ─────────────────────────────────────────────────────

export const invokePlanningAgent = tool(
  async (
    { user_requirements, instructions = "" }: { user_requirements: string; instructions?: string },
    runtime: RT,
  ) => {
    const ctx = runtime?.context;
    if (!ctx) return AgentToolResult.error("No project context.", "NO_CONTEXT").toString();

    const projectId = ctx.project_id;
    const pType = ctx.project_type ?? "full_stack_app";
    const sType = ctx.stack_type ?? null;

    const agent = await getBuilderAgent("planner", pType, sType);

    const tasksExists = existsSync(path.join(ctx.artifacts_path, "tasks.md"));

    let message: string;
    if (tasksExists) {
      message = (
        `FOLLOW-UP REQUEST: ${user_requirements}\n\n` +
        `ORCHESTRATOR CONTEXT: ${instructions}\n\n` +
        "TASK: This is a FOLLOW-UP request. The project already exists.\n\n" +
        "STEPS:\n" +
        "1. READ existing `tasks.md` — note the LAST phase numbers for backend and frontend\n" +
        "2. READ relevant spec files (API_SPEC.md, UI_SPECS.md) to understand current architecture\n" +
        "3. If new models/endpoints needed → UPDATE API_SPEC.md with new additions\n" +
        "4. If new pages/components needed → UPDATE UI_SPECS.md with new additions\n" +
        "5. APPEND new follow-up phases to `tasks.md` using edit_file (NEVER overwrite existing phases)\n" +
        "   - Use next available phase number\n" +
        "   - Create SEPARATE phases for backend and frontend\n" +
        "   - Write DETAILED tasks with file paths and specific actions\n" +
        "   - Max 3 tasks per phase (2 real + 1 verify/build)\n" +
        "6. Return summary: which phases added, which specs updated\n\n" +
        "CRITICAL: Preserve all existing [x] and [/] marks. Only APPEND new phases."
      );
    } else {
      message = (
        `REQUIREMENTS: ${user_requirements}\n\n` +
        `ORCHESTRATOR INSTRUCTIONS: ${instructions}\n\n` +
        "TASK: Generate full project specifications in `deverse_artifacts/`.\n\n" +
        "⚠️ MANDATORY: You MUST create ALL 4 files:\n" +
        "1. deverse_artifacts/Overview.md\n" +
        "2. deverse_artifacts/specs/API_SPEC.md\n" +
        "3. deverse_artifacts/specs/UI_SPECS.md\n" +
        "4. deverse_artifacts/tasks.md ← CRITICAL! Backend/Frontend agents need this!\n\n" +
        "Return ONLY a brief summary confirming all 4 files were created."
      );

      if (sType === "bun_monorepo") {
        message += "\n\n🦀 BUN MONOREPO ARCHITECTURE\n" +
          "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n" +
          "This is a BUN_MONOREPO project with SPECIALIST builder agents per artifact type:\n\n" +
          "**Specialist Builders (Orchestrator routes phases to these):**\n" +
          "- API work → api_builder (Hono TypeScript expert)\n" +
          "- Webapp/React UI → web_builder (React/Tailwind/shadcn expert)\n" +
          "- Dashboard/charts → dashboard_builder (Recharts expert)\n" +
          "- Slides → slides_builder (presentation expert)\n" +
          "- Scaffolding new artifacts → coder (only agent with scaffold_artifact tool)\n\n" +
          "**Task Format in tasks.md:**\n" +
          "- Phase 1 = scaffolding (coder). Subsequent phases = one artifact type per phase.\n" +
          "- Task IDs: [SETUP-01], [APP-api-01], [APP-webapp-01], [APP-dashboard-01], [APP-slides-01]\n" +
          "- Keep each phase focused on ONE artifact type.\n\n" +
          "IMPORTANT: Do NOT mix artifact types inside one phase.\n";
      }

      if (pType === "frontend_only") {
        message += "\n\n⚠️ PROJECT TYPE: FRONTEND-ONLY\n" +
          "This project has NO backend, NO database, NO API.\n" +
          "- Do NOT create API_SPEC.md\n" +
          "- Generate ONLY frontend phases\n" +
          "- The mandatory files are: Overview.md, UI_SPECS.md, tasks.md (3 files, NOT 4)";
      }
    }

    const [config, ctxForAgent] = getAgentConfig(ctx, "planner");
    const result = await invokeAgent(agent, message, config, ctxForAgent);

    if (result && typeof result === "string" && result.includes("Clarification needed")) {
      return (
        "🤔 PLANNER IS ASKING A QUESTION\n" +
        "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n" +
        `${result}\n\n` +
        "⚠️ DO NOT CALL invoke_planning_agent AGAIN!\n" +
        "The Planner is paused, waiting for user to answer.\n" +
        "You should STOP here and wait for the user's response."
      );
    }

    if (result instanceof AgentToolResult && !result.success) return result.toString();

    const resultStr = result instanceof AgentToolResult ? result.toString() : String(result);

    // Verify tasks.md was created
    const tasksPath = path.join(ctx.artifacts_path, "tasks.md");
    if (existsSync(tasksPath)) {
      const tasksContent = readFileSync(tasksPath, "utf-8");
      const isBunMonorepo = sType === "bun_monorepo";
      const allPhases = [...tasksContent.matchAll(/### (Phase \d+[^:\n]*)/g)].map(m => m[1]);

      let nextSteps: string;
      if (isBunMonorepo) {
        nextSteps = "\n\n🚀 PLANNING COMPLETE! NOW YOU MUST EXECUTE:\n" +
          "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n" +
          "1. IMMEDIATELY call read_file(\"deverse_artifacts/tasks.md\")\n" +
          "2. For EACH phase, look at its task IDs to identify the artifact type\n" +
          "3. Route each phase to the correct specialist builder:\n\n" +
          "   BUILDER ROUTING (pick agent_type for spawn_phase_executor):\n" +
          "   • Scaffold/setup phases (SETUP-xx tasks)  → agent_type=\"coder\"\n" +
          "   • API phases (APP-api-xx tasks)           → agent_type=\"api_builder\"\n" +
          "   • Webapp phases (APP-webapp-xx tasks)     → agent_type=\"web_builder\"\n" +
          "   • Dashboard phases (APP-dashboard-xx)     → agent_type=\"dashboard_builder\"\n" +
          "   • Slides phases (APP-slides-xx tasks)     → agent_type=\"slides_builder\"\n\n" +
          `📋 BUN_MONOREPO PHASES DETECTED: ${allPhases.length}\n` +
          `   ${allPhases.slice(0, 5).join(", ")}${allPhases.length > 5 ? "..." : ""}\n\n` +
          "⚠️ DO NOT use \"backend\" or \"frontend\" — those are for legacy projects only.\n";
      } else {
        nextSteps = "\n\n🚀 PLANNING COMPLETE! NOW YOU MUST EXECUTE:\n" +
          "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n" +
          "1. IMMEDIATELY call read_file(\"deverse_artifacts/tasks.md\")\n" +
          "2. Extract ALL task IDs for each phase\n" +
          "3. Call spawn_phase_executor for EACH backend phase, then EACH frontend phase\n\n" +
          `📋 PHASES DETECTED: ${allPhases.length}\n` +
          `   ${allPhases.slice(0, 3).join(", ")}${allPhases.length > 3 ? "..." : ""}\n\n` +
          "⚠️ DO NOT STOP HERE! Call read_file now, then spawn_phase_executor for each phase!\n";
      }

      return resultStr + nextSteps;
    } else {
      return AgentToolResult.error(
        `PLANNING FAILED: tasks.md was NOT created!\n` +
        `Please call invoke_planning_agent again with clearer requirements.\n\n` +
        `Original response: ${resultStr}`,
        "TASKS_NOT_CREATED",
      ).toString();
    }
  },
  {
    name: "invoke_planning_agent",
    description: "Call the Planner Agent to generate project specifications and tasks.md.",
    schema: z.object({
      user_requirements: z.string().describe("Description of what the user wants to build"),
      instructions: z.string().optional().describe("Specific guidance for the planner"),
    }),
  },
);

// ── spawnPhaseCore (the shared body extracted from spawn_phase_executor) ───────
// Mirrors Python's spawn_phase_executor.func bypass via concurrent_phase_executor.

async function spawnPhaseCore({
  phase_name, agent_type, task_ids, display_title = "", instructions = "",
  context_files, ctx, recursion_limit = 500,
}: {
  phase_name: string; agent_type: string; task_ids: string[]; display_title?: string;
  instructions?: string; context_files?: string[];
  ctx: ProjectContext; recursion_limit?: number;
}): Promise<string | AgentToolResult> {
  const projectId = ctx.project_id;
  const pType = ctx.project_type ?? "full_stack_app";
  const sType = ctx.stack_type ?? null;
  const runId = ctx.run_id ?? null;
  const publishFn = ctx.publish_fn;

  const phaseMatch = phase_name.match(/phase\s*(\d+)/i);
  const phaseNumber = phaseMatch ? parseInt(phaseMatch[1]!, 10) : 1;

  // Phase-specific thread ID (fresh context window per phase)
  const phaseThreadId = `phase${phaseNumber}_${agent_type}_${projectId}`;

  const config = {
    configurable: { thread_id: phaseThreadId, project_id: projectId },
    recursion_limit,
    tags: [`thread_id:${phaseThreadId}`],
  };

  // Emit AGENT_START
  const startEvent = {
    type: "AGENT_START", _sse_event: "AGENT_START",
    phase_name: display_title || phase_name, phase_number: phaseNumber,
    agent_type, task_ids, display_title: display_title || phase_name,
    source_thread: phaseThreadId, run_id: runId,
  };
  publishFn ? publishFn(startEvent) : void startEvent;

  // Resolve context files
  const defaultFiles = (() => {
    if (agent_type.toLowerCase() === "backend") return ["API_SPEC.md", "Overview.md"];
    if (agent_type.toLowerCase() === "coder") return ["UI_SPECS.md", "API_SPEC.md", "Overview.md", "ui_design_system.md"];
    return ["UI_SPECS.md", "API_SPEC.md", "Overview.md", "ui_design_system.md"];
  })();
  const files = context_files ?? defaultFiles;

  function readContextFile(filename: string): string {
    const p = ["API_SPEC.md", "UI_SPECS.md"].includes(filename)
      ? path.join(ctx.artifacts_path, "specs", filename)
      : path.join(ctx.artifacts_path, filename);
    if (!existsSync(p)) return "";
    try {
      const c = readFileSync(p, "utf-8");
      return `\n\n## ${filename}\n\`\`\`\n${c}\n\`\`\``;
    } catch { return ""; }
  }

  const contextContent = files.map(f => readContextFile(f)).join("");
  const tasksPath = path.join(ctx.artifacts_path, "tasks.md");
  const tasksContent = existsSync(tasksPath) ? readFileSync(tasksPath, "utf-8") : "";

  let prevSummary = "";
  const summariesPath = path.join(ctx.artifacts_path, "summaries");
  if (phaseNumber > 1) {
    const prevFile = path.join(summariesPath, `phase${phaseNumber - 1}_${agent_type}.md`);
    if (existsSync(prevFile)) {
      try { prevSummary = readFileSync(prevFile, "utf-8").slice(0, 1000); } catch { /* skip */ }
    }
  }

  const taskContext = `\n\n📋 YOUR ASSIGNED TASK IDS: ${JSON.stringify(task_ids)}\n` +
    `You must ONLY work on tasks with these IDs: ${task_ids.join(", ")}\n` +
    "Do NOT update any tasks outside this list!\n";

  const prevContext = prevSummary ? `\n\n📝 PREVIOUS PHASE SUMMARY:\n${prevSummary}\n` : "";

  const textMessage = (
    `PHASE EXECUTION: ${phase_name}\n` +
    `Agent Type: ${agent_type.toUpperCase()}\n\n` +
    `INSTRUCTIONS: ${instructions}\n` +
    contextContent + prevContext + taskContext +
    `\n## tasks.md\n\`\`\`\n${tasksContent}\n\`\`\`\n\n` +
    "REQUIREMENTS:\n" +
    "1. The spec files are already provided above - DO NOT call read_file for them\n" +
    "2. Work ONLY on task lines in your assignment\n" +
    "3. Mark each task in_progress when starting, complete when done\n" +
    "4. Return a brief summary of what was accomplished\n"
  );

  // Create the sub-agent (fresh per phase)
  let agent;
  try {
    agent = await getBuilderAgent(agent_type, pType, sType);
  } catch (e) {
    return AgentToolResult.error(
      `Unknown agent_type '${agent_type}'. Use 'web_builder', 'api_builder', 'slides_builder', 'dashboard_builder', or 'coder'.`,
      "INVALID_AGENT_TYPE",
    );
  }

  const phaseCtx: ProjectContext = { ...ctx, thread_id: phaseThreadId };

  const startTime = Date.now();
  let result: string | AgentToolResult;
  let status = "✅";

  try {
    result = await invokeAgent(agent, textMessage, config as AgentConfig, phaseCtx);

    // Retry once on transient failure (same thread so agent sees history)
    if (result instanceof AgentToolResult && !result.success && result.status === ToolStatus.RETRY) {
      const resumeMsg = "The previous execution was interrupted by a transient API error. Continue from where you left off.";
      result = await invokeAgent(agent, resumeMsg, config as AgentConfig, phaseCtx);
    }

    if (result instanceof AgentToolResult && !result.success) {
      status = "❌";
      // Write .continue-here.md
      writeContinueHere(ctx, phase_name, agent_type, phaseThreadId, task_ids, String(result.error_message));
    }
  } catch (e) {
    result = AgentToolResult.error(`Phase failed: ${String(e)}`, "PHASE_FAILED");
    status = "❌";
    writeContinueHere(ctx, phase_name, agent_type, phaseThreadId, task_ids, String(e));
  }

  const duration = Math.round((Date.now() - startTime) / 1000);

  // Write phase summary on success
  if (status === "✅") {
    mkdirSync(summariesPath, { recursive: true });
    try {
      const cleanResult = result instanceof AgentToolResult ? result.toString() : String(result);
      writeFileSync(path.join(summariesPath, `phase${phaseNumber}_${agent_type}.md`), `# ${phase_name} Summary\n\n${cleanResult}`);
    } catch { /* non-fatal */ }
  }

  // Append to EXECUTION_LOG.md
  try {
    const logPath = path.join(ctx.artifacts_path, "EXECUTION_LOG.md");
    const logExists = existsSync(logPath);
    const startISO = new Date(startTime).toISOString().slice(11, 19);
    let row = logExists ? "" : "# Execution Log\n\n| Phase | Thread ID | Start | Duration | Status |\n|:---|:---|:---|:---|:---|\n";
    row += `| Phase ${phaseNumber} (${agent_type}) | ${phaseThreadId} | ${startISO} | ${duration}s | ${status} |\n`;
    writeFileSync(logPath, (logExists ? readFileSync(logPath, "utf-8") : "") + row);
  } catch { /* non-fatal */ }

  // Emit AGENT_COMPLETE
  const completeEvent = {
    type: "AGENT_COMPLETE", _sse_event: "AGENT_COMPLETE",
    phase_name, agent_type, status,
    result: String(result).slice(0, 500),
    source_thread: phaseThreadId,
  };
  publishFn ? publishFn(completeEvent) : void completeEvent;

  return result;
}

function writeContinueHere(
  ctx: ProjectContext, phaseName: string, agentType: string,
  threadId: string, taskIds: string[], errorMsg: string,
) {
  try {
    const p = path.join(ctx.artifacts_path, ".continue-here.md");
    writeFileSync(p,
      `# Continue From Here\n\n## Failed Phase\n- **Phase**: ${phaseName}\n- **Agent Type**: ${agentType}\n` +
      `- **Thread ID**: ${threadId}\n- **Timestamp**: ${new Date().toISOString()}\n\n` +
      `## Task IDs\n${JSON.stringify(taskIds)}\n\n## Error\n\`\`\`\n${errorMsg}\n\`\`\`\n\n` +
      `## Recovery\nRetry: \`spawn_phase_executor("${phaseName}", "${agentType}", task_ids=[...])\`\n`,
    );
  } catch { /* non-fatal */ }
}

// ── spawn_phase_executor ──────────────────────────────────────────────────────

export const spawnPhaseExecutor = tool(
  async (
    {
      phase_name, agent_type, task_ids, display_title = "", context_files, instructions = "",
    }: {
      phase_name: string; agent_type: string; task_ids: string[];
      display_title?: string; context_files?: string[]; instructions?: string;
    },
    runtime: RT,
  ) => {
    const ctx = runtime?.context;
    if (!ctx) return AgentToolResult.error("No project context.", "NO_CONTEXT").toString();

    // Flatten in case LLM wraps task_ids in an extra list
    const flatIds: string[] = [];
    for (const item of task_ids) {
      if (Array.isArray(item)) flatIds.push(...item.map(String));
      else flatIds.push(String(item));
    }

    if (!flatIds.length)
      return AgentToolResult.error(
        "task_ids is REQUIRED and cannot be empty.\nRead tasks.md first to get the task IDs.",
        "MISSING_TASK_IDS",
      ).toString();

    const result = await spawnPhaseCore({
      phase_name, agent_type, task_ids: flatIds, display_title,
      instructions, context_files, ctx,
    });
    return result instanceof AgentToolResult ? result.toString() : result;
  },
  {
    name: "spawn_phase_executor",
    description:
      "Spawn a fresh agent to execute a specific phase. Each phase gets a fresh context window.",
    schema: z.object({
      phase_name: z.string().describe("Exact phase name from tasks.md, e.g. 'Phase 1: Setup'"),
      agent_type: z.string().describe("'web_builder', 'api_builder', 'slides_builder', 'dashboard_builder', 'coder', 'backend', or 'frontend'"),
      task_ids: z.array(z.string()).describe("REQUIRED — Task IDs from tasks.md, e.g. ['B1-01','B1-02']"),
      display_title: z.string().optional().describe("User-friendly title for UI"),
      context_files: z.array(z.string()).optional().describe("Files to pre-read into context"),
      instructions: z.string().optional().describe("Additional instructions for this phase"),
    }),
  },
);

// ── concurrent_phase_executor ─────────────────────────────────────────────────

export const concurrentPhaseExecutor = tool(
  async (
    {
      phase_name, backend_task_ids, frontend_task_ids,
      backend_instructions = "", frontend_instructions = "",
      backend_context_files, frontend_context_files,
      backend_display_title = "", frontend_display_title = "",
    }: {
      phase_name: string;
      backend_task_ids: string[]; frontend_task_ids: string[];
      backend_instructions?: string; frontend_instructions?: string;
      backend_context_files?: string[]; frontend_context_files?: string[];
      backend_display_title?: string; frontend_display_title?: string;
    },
    runtime: RT,
  ) => {
    const ctx = runtime?.context;
    if (!ctx) return AgentToolResult.error("No project context.", "NO_CONTEXT").toString();

    // Flatten IDs
    const flatIds = (ids: string[]): string[] => {
      const out: string[] = [];
      for (const i of ids) Array.isArray(i) ? out.push(...i.map(String)) : out.push(String(i));
      return out;
    };

    const bIds = flatIds(backend_task_ids);
    const fIds = flatIds(frontend_task_ids);
    const bCtxFiles = backend_context_files ?? ["API_SPEC.md", "Overview.md"];
    const fCtxFiles = frontend_context_files ?? ["UI_SPECS.md", "API_SPEC.md", "Overview.md", "ui_design_system.md"];

    const TIMEOUT_MS = 30 * 60 * 1000;

    try {
      const [backendResult, frontendResult] = await Promise.race([
        Promise.all([
          spawnPhaseCore({
            phase_name, agent_type: "backend", task_ids: bIds,
            instructions: backend_instructions, context_files: bCtxFiles,
            display_title: backend_display_title || phase_name, ctx,
          }),
          spawnPhaseCore({
            phase_name, agent_type: "frontend", task_ids: fIds,
            instructions: frontend_instructions, context_files: fCtxFiles,
            display_title: frontend_display_title || phase_name, ctx,
          }),
        ]),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("CONCURRENT_TIMEOUT")), TIMEOUT_MS),
        ),
      ]);

      const failed: string[] = [];
      if (backendResult instanceof AgentToolResult && !backendResult.success)
        failed.push(`Backend: ${backendResult.error_message}`);
      if (frontendResult instanceof AgentToolResult && !frontendResult.success)
        failed.push(`Frontend: ${frontendResult.error_message}`);

      if (failed.length)
        return AgentToolResult.error("Phase partially failed:\n" + failed.join("\n"), "PHASE_PARTIAL_FAILURE").toString();

      return (
        `✅ CONCURRENT EXECUTION COMPLETE: ${phase_name}\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
        `BACKEND RESULT:\n${String(backendResult)}\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
        `FRONTEND RESULT:\n${String(frontendResult)}\n`
      );
    } catch (e) {
      const msg = String(e);
      if (msg.includes("CONCURRENT_TIMEOUT"))
        return AgentToolResult.error("Concurrent phase execution timed out after 30 minutes.", "CONCURRENT_TIMEOUT").toString();
      return AgentToolResult.error(`Concurrent execution failed: ${msg}`, "CONCURRENT_EXEC_ERROR").toString();
    }
  },
  {
    name: "concurrent_phase_executor",
    description: "Execute backend and frontend phases CONCURRENTLY (in parallel). Use for legacy django_nextjs projects.",
    schema: z.object({
      phase_name: z.string(),
      backend_task_ids: z.array(z.string()),
      frontend_task_ids: z.array(z.string()),
      backend_instructions: z.string().optional(),
      frontend_instructions: z.string().optional(),
      backend_context_files: z.array(z.string()).optional(),
      frontend_context_files: z.array(z.string()).optional(),
      backend_display_title: z.string().optional(),
      frontend_display_title: z.string().optional(),
    }),
  },
);

// ── ORCHESTRATOR_TOOLS ────────────────────────────────────────────────────────

export const ORCHESTRATOR_TOOLS = [
  invokePlanningAgent,
  getProjectStructure,
  spawnPhaseExecutor,
  concurrentPhaseExecutor,
  think,
  ...FILESYSTEM_TOOLS,
  updateTaskStatus,
  scaffoldArtifact,
  readProjectContext,
];

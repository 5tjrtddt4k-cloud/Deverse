// Async run manager — one agent run per project.
//
// Port of apps/agents/agent_manager.py (_run_agent + start/stop). Django ran the
// sync orchestrator.invoke() in asyncio.to_thread and used a callback handler for
// streaming. Here the agent is async-native: we drive it with streamEvents()
// (see stream-consumer.ts) directly on the one event loop — no threads, no
// callback handler. Concurrency between phases is just Promises inside the tools.

import { rm, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";

import { HumanMessage } from "@langchain/core/messages";
import { Command, isInterrupted } from "@langchain/langgraph";
import {
  createOrchestrator,
  clearThreadCheckpoint,
  type ProjectContext,
} from "@deverse/agent-core";

import { db } from "../db/client";
import { projects, chatMessages } from "../db/schema";
import {
  AgentSession,
  getSession,
  setSession,
  deleteSession,
  type SseEvent,
} from "./session";
import { buildAgentContext } from "./context";
import { consumeAgentStream } from "./stream-consumer";

export type RunMode = "chat" | "initial" | "resume";

export interface StartAgentOptions {
  projectId: string;
  message: string;
  userId: string;
  mode?: RunMode;
  resumeAnswer?: string | null;
  threadId?: string | null;
}

const AGENT_TIMEOUT_MS = 7200_000; // 2 hours, matches Django asyncio.wait_for
const SESSION_TTL_MS = 60_000; // keep session for reconnect replay after finish

/**
 * Start an agent for a project. Returns immediately with the run_id.
 * Idempotent: if a run is already in flight for the project, returns its run_id.
 */
export function startAgent(opts: StartAgentOptions): string {
  const { projectId, message, userId, mode = "chat", resumeAnswer = null } = opts;

  const existing = getSession(projectId);
  if (existing && existing.running) return existing.runId;

  const runId = randomUUID();
  const threadId = opts.threadId || projectId;
  const session = new AgentSession(projectId, runId);
  setSession(session);

  // Fire-and-forget: the run drives itself and cleans up via the registry.
  void runWithTimeout(session, {
    projectId,
    message,
    userId,
    mode,
    resumeAnswer,
    threadId,
    runId,
  });

  return runId;
}

/** Stop a running agent: abort the stream, mark paused, notify the frontend. */
export async function stopAgent(projectId: string): Promise<boolean> {
  const session = getSession(projectId);
  if (!session || !session.running) {
    // No live run — still persist the pause flag for consistency.
    await db
      .update(projects)
      .set({ agent_paused: true, paused_reason: "user_manual" })
      .where(eq(projects.id, projectId))
      .catch(() => {});
    return false;
  }

  session.abort.abort();
  session.publish({
    type: "STATUS",
    _sse_event: "STATUS",
    status: "idle",
    project_id: projectId,
    thread_id: projectId,
  });

  await db
    .update(projects)
    .set({ agent_paused: true, paused_reason: "user_manual" })
    .where(eq(projects.id, projectId))
    .catch(() => {});

  return true;
}

interface RunArgs {
  projectId: string;
  message: string;
  userId: string;
  mode: RunMode;
  resumeAnswer: string | null;
  threadId: string;
  runId: string;
}

async function runWithTimeout(session: AgentSession, args: RunArgs): Promise<void> {
  const timer = setTimeout(() => {
    session.abort.abort();
    session.publish({
      type: "ERROR",
      _sse_event: "ERROR",
      error:
        "The AI agent timed out after extended processing. Your progress has been saved. Send 'continue' to resume.",
      error_code: "AGENT_TIMEOUT",
      project_id: args.projectId,
      thread_id: args.threadId,
    });
    session.publish({
      type: "STATUS",
      _sse_event: "STATUS",
      status: "idle",
      project_id: args.projectId,
      thread_id: args.threadId,
    });
  }, AGENT_TIMEOUT_MS);

  try {
    await runAgent(session, args);
  } finally {
    clearTimeout(timer);
    session.running = false;
    setTimeout(() => deleteSession(args.projectId, args.runId), SESSION_TTL_MS);
  }
}

async function runAgent(session: AgentSession, args: RunArgs): Promise<void> {
  const { projectId, userId, mode, resumeAnswer, threadId, runId } = args;
  const publish = session.publish;

  try {
    const project = await db.query.projects.findFirst({ where: eq(projects.id, projectId) });
    if (!project) return;

    // Pause guard — mirrors _run_agent's agent_paused early return.
    if (project.agent_paused && mode !== "resume") return;

    // Build the context and attach the SSE seam. Sub-agents spawned inside tools
    // inherit publish_fn, so their events land on this same session/queue.
    const context: ProjectContext = buildAgentContext({
      project,
      userId,
      threadId,
      resumeAnswer,
      runId,
    });
    context.publish_fn = publish;

    // initial mode: wipe checkpoint + stale artifacts so the planner starts fresh.
    if (mode === "initial") {
      await clearThreadCheckpoint(projectId);
      if (existsSync(context.artifacts_path)) {
        await rm(context.artifacts_path, { recursive: true, force: true });
      }
      await mkdir(context.artifacts_path, { recursive: true });
    }

    const orchestrator = await createOrchestrator(
      project.project_type as Parameters<typeof createOrchestrator>[0],
      project.stack_type ?? undefined,
    );

    // Build the run input.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let input: any;
    if (mode === "resume" && resumeAnswer) {
      input = new Command({ resume: resumeAnswer });
    } else {
      const content =
        mode === "initial" ? buildInitialContent(project) : args.message;

      if (mode === "initial") {
        // Persist + announce the user's project description (Django parity).
        await db
          .insert(chatMessages)
          .values({ project_id: projectId, sender: "user", content: project.description })
          .catch(() => {});
        publish({
          type: "USER_MESSAGE",
          _sse_event: "USER_MESSAGE",
          content: project.description,
          project_id: projectId,
          thread_id: threadId,
        });
      }

      input = { messages: [new HumanMessage(content)] };
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const streamOptions: any = {
      version: "v2",
      configurable: { thread_id: threadId },
      context,
      recursionLimit: 300,
      signal: session.abort.signal,
    };

    const stream = await orchestrator.streamEvents(input, streamOptions);
    await consumeAgentStream(stream, { projectId, threadId, runId, publish });

    // ── Post-run: HITL interrupt detection (clarification) ────────────────────
    const state = await orchestrator.getState({ configurable: { thread_id: threadId } });
    const interruptValue = extractClarification(state);
    if (interruptValue) {
      publish({
        type: "CLARIFICATION_NEEDED",
        _sse_event: "CLARIFICATION_NEEDED",
        project_id: projectId,
        thread_id: threadId,
        source_agent: interruptValue.source_agent ?? "unknown",
        question: interruptValue.question,
        options: interruptValue.options,
      });
      return; // paused, waiting on the user — no idle STATUS
    }

    // Normal completion. The orchestrator's final user-facing text was already
    // streamed by the consumer (AI_MESSAGE + AI_TOKEN_END), so we only flip idle.
    publish({
      type: "STATUS",
      _sse_event: "STATUS",
      status: "idle",
      project_id: projectId,
      thread_id: threadId,
    });
  } catch (err) {
    // A user stop aborts the stream — that is expected, not an error.
    if (session.abort.signal.aborted) return;

    // Clear the (possibly corrupt) checkpoint so the next message starts clean —
    // a pending tool call with no ToolMessage makes continuation impossible.
    await clearThreadCheckpoint(threadId).catch(() => {});

    publish({
      type: "ERROR",
      _sse_event: "ERROR",
      error: err instanceof Error ? err.message : String(err),
      error_code: "AGENT_ERROR",
      project_id: projectId,
      thread_id: threadId,
    });
    publish({
      type: "STATUS",
      _sse_event: "STATUS",
      status: "idle",
      project_id: projectId,
      thread_id: threadId,
    });
  }
}

// ── Clarification extraction from the post-run state snapshot ──────────────────

interface ClarificationValue {
  type?: string;
  source_agent?: string;
  question?: unknown;
  options?: unknown;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function extractClarification(state: any): ClarificationValue | null {
  // Pending interrupts surface on the snapshot's tasks[].interrupts[].
  const tasks = (state?.tasks ?? []) as Array<{ interrupts?: Array<{ value?: unknown }> }>;
  for (const task of tasks) {
    for (const intr of task.interrupts ?? []) {
      const v = intr.value as ClarificationValue | undefined;
      if (v && v.type === "clarification") return v;
    }
  }
  // Fallback: isInterrupted type-guard over the values (defensive).
  if (state && isInterrupted(state)) {
    const arr = (state as { __interrupt__?: Array<{ value?: ClarificationValue }> }).__interrupt__;
    const v = arr?.[0]?.value;
    if (v && v.type === "clarification") return v;
  }
  return null;
}

// ── Initial-mode message framing (port of _run_agent initial content) ─────────

type ProjectLike = typeof projects.$inferSelect;

function buildInitialContent(project: ProjectLike): string {
  const pType = project.project_type ?? "full_stack_app";

  if (pType === "data_visualizer" || pType === "slides") {
    const label = pType === "data_visualizer" ? "DATA VISUALIZER" : "SLIDES";
    const schema = JSON.stringify(project.data_schema_cache ?? {}, null, 2).slice(0, 8000);
    return (
      `USER REQUIREMENTS:\n${project.description}\n\n` +
      `PROJECT TYPE: ${label}\n\n` +
      `DATA SCHEMA:\n\`\`\`json\n${schema}\n\`\`\`\n\n` +
      `Data files are already written to /src/data/ in the workspace.\n` +
      `Analyze the schema and begin planning.`
    );
  }

  if (pType === "frontend_only") {
    return (
      `USER REQUIREMENTS (Initial Project Description):\n${project.description}\n\n` +
      `This is the initial project setup. Please analyze the requirements and begin planning.\n\n` +
      `⚠️ PROJECT TYPE: FRONTEND-ONLY\n` +
      `This project has NO backend server, NO database, NO API.\n` +
      `- Generate ONLY frontend phases\n` +
      `- Do NOT create API_SPEC.md\n` +
      `- Use mock data or localStorage where needed`
    );
  }

  return (
    `USER REQUIREMENTS (Initial Project Description):\n${project.description}\n\n` +
    `This is the initial project setup. Please analyze the requirements and begin planning.`
  );
}

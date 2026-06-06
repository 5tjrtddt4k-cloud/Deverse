// streamEvents(v2) consumer — the token + activity producer.
//
// Architecture (see Phase 8 spec): there is NO LangChain callback handler. We
// drive the agent with agent.streamEvents(input, { version:"v2" }) and translate
// its lifecycle events into the SSE contract the frontend already speaks:
//
//   on_chat_model_stream → AI_TOKEN          (buffered ~6 tok / 80ms)
//   on_chat_model_end    → AI_MESSAGE / AI_THINKING_END / AI_TOKEN_END / TOKEN_USAGE
//   on_tool_start        → ACTIVITY (running)
//   on_tool_end          → ACTIVITY (complete/error)
//   on_tool_error        → ACTIVITY (interrupt=complete, else error)
//
// Activity events that Phase-7 tools already emit (AGENT_START/PHASE_START/…)
// arrive out-of-band via context.publish_fn — they are NOT re-derived here.
// installed: @langchain/core streamEvents only supports v1/v2 (NOT v3).

import { randomUUID } from "node:crypto";
import { db } from "../db/client";
import { agentActivities, chatMessages } from "../db/schema";
import type { SseEvent } from "./session";
import {
  classifyMessage,
  deriveAgentType,
  extractTitle,
  getMessageAudience,
  getToolDisplay,
} from "./events";

// Loose shapes — the streamEvents tuple is [BaseMessage, meta]; here we read the
// fields we need without pinning to provider-specific message classes.
interface ChunkLike {
  content?: unknown;
  tool_calls?: unknown[];
  usage_metadata?: Record<string, unknown> | null;
  response_metadata?: Record<string, unknown> | null;
  additional_kwargs?: Record<string, unknown> | null;
}
interface StreamEventLike {
  event: string;
  name: string;
  run_id: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
  data?: { input?: unknown; output?: unknown; chunk?: unknown };
}

const TOKEN_FLUSH_COUNT = 6;
const TOKEN_FLUSH_MS = 80;

// Extract plain text from a message/chunk content (string | content blocks).
// Only "text" blocks count — Anthropic "thinking" blocks are excluded from the
// user-facing token stream.
function extractText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    let out = "";
    for (const block of content) {
      if (typeof block === "string") out += block;
      else if (block && typeof block === "object") {
        const b = block as Record<string, unknown>;
        if (b.type === "text" && typeof b.text === "string") out += b.text;
      }
    }
    return out;
  }
  return "";
}

function num(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

interface LlmRun {
  messageId: string;
  agentType: string;
  audience: "user" | "orchestrator";
  buffer: string[];
  lastFlush: number;
}

interface ToolRun {
  activityId: string;
  toolName: string;
  agentType: string;
}

export interface StreamConsumerOptions {
  projectId: string;
  threadId: string;
  runId: string | null;
  publish: (event: SseEvent) => void;
}

/**
 * Consume an agent.streamEvents(v2) iterable and publish SSE events.
 * Resolves when the stream is exhausted (run complete or interrupted). Throws if
 * the underlying stream throws (e.g. a GraphInterrupt bubbling) — the run
 * manager catches that and handles HITL / errors.
 */
export async function consumeAgentStream(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  stream: AsyncIterable<any>,
  opts: StreamConsumerOptions,
): Promise<void> {
  const { projectId, threadId, runId, publish } = opts;
  const llmRuns = new Map<string, LlmRun>();
  const toolRuns = new Map<string, ToolRun>();

  const flushTokens = (run: LlmRun): void => {
    if (!run.buffer.length) return;
    const chunk = run.buffer.join("");
    run.buffer = [];
    run.lastFlush = Date.now();
    if (run.audience !== "user") return; // only the orchestrator streams to the user
    publish({
      type: "AI_TOKEN",
      _sse_event: "AI_TOKEN",
      message_id: run.messageId,
      token: chunk,
      agent_type: run.agentType,
      project_id: projectId,
      thread_id: threadId,
    });
  };

  for await (const raw of stream) {
    const ev = raw as StreamEventLike;
    switch (ev.event) {
      // ── LLM lifecycle ──────────────────────────────────────────────────────
      case "on_chat_model_start": {
        const agentType = deriveAgentType(ev.tags);
        llmRuns.set(ev.run_id, {
          messageId: randomUUID(),
          agentType,
          audience: getMessageAudience(agentType),
          buffer: [],
          lastFlush: Date.now(),
        });
        publish({
          type: "STATUS",
          _sse_event: "STATUS",
          status: "working",
          message: "Thinking...",
          agent_type: agentType,
          project_id: projectId,
          thread_id: threadId,
        });
        break;
      }

      case "on_chat_model_stream": {
        const run = llmRuns.get(ev.run_id);
        if (!run) break;
        const text = extractText((ev.data?.chunk as ChunkLike | undefined)?.content);
        if (!text) break;
        run.buffer.push(text);
        if (
          run.buffer.length >= TOKEN_FLUSH_COUNT ||
          Date.now() - run.lastFlush >= TOKEN_FLUSH_MS
        ) {
          flushTokens(run);
        }
        break;
      }

      case "on_chat_model_end": {
        const run = llmRuns.get(ev.run_id) ?? {
          messageId: randomUUID(),
          agentType: deriveAgentType(ev.tags),
          audience: getMessageAudience(deriveAgentType(ev.tags)),
          buffer: [],
          lastFlush: Date.now(),
        };
        flushTokens(run);
        llmRuns.delete(ev.run_id);

        const output = ev.data?.output as ChunkLike | undefined;
        const text = extractText(output?.content).trim();
        const hasToolCalls =
          Array.isArray(output?.tool_calls) && output.tool_calls.length > 0
            ? true
            : Boolean((output?.additional_kwargs as Record<string, unknown> | undefined)?.tool_calls);

        publishTokenUsage(output, run.agentType);
        emitMessage(text, hasToolCalls, run);
        break;
      }

      // ── Tool lifecycle → ACTIVITY ──────────────────────────────────────────
      case "on_tool_start": {
        const agentType = deriveAgentType(ev.tags);
        const display = getToolDisplay(ev.name);
        const input = (ev.data?.input ?? {}) as Record<string, unknown>;
        const isRetry = Boolean(input.is_retry);
        const tryReason = typeof input.try_reason === "string" ? input.try_reason : "";
        const activityId = randomUUID();
        toolRuns.set(ev.run_id, { activityId, toolName: ev.name, agentType });

        publish({
          type: display.type,
          _sse_event: "ACTIVITY",
          id: activityId,
          tool: ev.name,
          icon: isRetry ? "🔄" : display.icon,
          label: isRetry ? "Retrying" : display.running_label,
          title: extractTitle(ev.name, input),
          try_reason: tryReason || null,
          status: "running",
          is_retry: isRetry,
          agent_type: agentType,
          phase_name: agentType,
          phase_title: "",
          project_id: projectId,
          thread_id: threadId,
          run_id: runId,
          timestamp: Date.now() / 1000,
        });

        void persistActivityStart(activityId, projectId, agentType, ev.name, extractTitle(ev.name, input), tryReason || display.running_label, runId, threadId);
        break;
      }

      case "on_tool_end": {
        const tr = toolRuns.get(ev.run_id);
        if (!tr) break;
        toolRuns.delete(ev.run_id);
        const display = getToolDisplay(tr.toolName);
        const outStr = toolOutputString(ev.data?.output);
        const isError =
          outStr.toLowerCase().startsWith("tool_result_error:") ||
          outStr.toLowerCase().startsWith("error:");
        const preview = cleanOutput(outStr).slice(0, 100);

        publish({
          type: display.type,
          _sse_event: "ACTIVITY",
          id: tr.activityId,
          tool: tr.toolName,
          icon: isError ? "❌" : "✅",
          label: isError ? "Failed" : display.complete_label,
          status: isError ? "error" : "complete",
          output_preview: preview || null,
          agent_type: tr.agentType,
          phase_name: tr.agentType,
          phase_title: "",
          project_id: projectId,
          thread_id: threadId,
          timestamp: Date.now() / 1000,
        });
        void persistActivityEnd(tr.activityId, isError ? "failed" : "complete", isError ? "Failed" : display.complete_label, cleanOutput(outStr).slice(0, 5000));
        break;
      }

      case "on_tool_error": {
        const tr = toolRuns.get(ev.run_id);
        if (!tr) break;
        toolRuns.delete(ev.run_id);
        const display = getToolDisplay(tr.toolName);
        const errStr = String((ev.data as { error?: unknown } | undefined)?.error ?? "");
        const isInterrupt = /interrupt/i.test(errStr) && /clarification|ask_user/i.test(errStr || tr.toolName);

        if (isInterrupt || tr.toolName === "ask_user") {
          publish({
            type: display.type,
            _sse_event: "ACTIVITY",
            id: tr.activityId,
            tool: tr.toolName,
            icon: "✅",
            label: "Asked question",
            status: "complete",
            output_preview: "Waiting for user response...",
            agent_type: tr.agentType,
            phase_name: tr.agentType,
            phase_title: "",
            project_id: projectId,
            thread_id: threadId,
            timestamp: Date.now() / 1000,
          });
          void persistActivityEnd(tr.activityId, "complete", "Asked question", "Waiting for user response...");
          break;
        }

        publish({
          type: display.type,
          _sse_event: "ACTIVITY",
          id: tr.activityId,
          tool: tr.toolName,
          icon: "❌",
          label: "Error",
          status: "error",
          error: errStr,
          agent_type: tr.agentType,
          project_id: projectId,
          thread_id: threadId,
          timestamp: Date.now() / 1000,
        });
        void persistActivityEnd(tr.activityId, "failed", "Error", `Error: ${errStr}`.slice(0, 5000));
        break;
      }

      default:
        break;
    }
  }

  // ── Helpers closing over publish/projectId/threadId ─────────────────────────

  function publishTokenUsage(output: ChunkLike | undefined, agentType: string): void {
    const usage = (output?.usage_metadata ?? undefined) as Record<string, unknown> | undefined;
    if (!usage) return;
    const inputDetails = (usage.input_token_details ?? {}) as Record<string, unknown>;
    const outputDetails = (usage.output_token_details ?? {}) as Record<string, unknown>;
    const inputTokens = num(usage.input_tokens) || num(usage.prompt_tokens);
    const outputTokens = num(usage.output_tokens) || num(usage.completion_tokens);
    const model =
      (output?.response_metadata?.model_name as string | undefined) ??
      (output?.response_metadata?.model as string | undefined) ??
      process.env.AGENT_MODEL ??
      "unknown";

    // Billing is STUBBED in OSS: we emit TOKEN_USAGE for the cost UI, but there
    // is no deduction and no CREDIT_EXHAUSTED gate. See agents/README seam.
    publish({
      type: "TOKEN_USAGE",
      _sse_event: "TOKEN_USAGE",
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      total_tokens: num(usage.total_tokens) || inputTokens + outputTokens,
      cache_read_tokens: num(inputDetails.cache_read),
      reasoning_tokens: num(outputDetails.reasoning),
      model,
      project_id: projectId,
      thread_id: threadId,
      agent: agentType,
    });
  }

  function emitMessage(text: string, hasToolCalls: boolean, run: LlmRun): void {
    if (!text || text.length < 10) return;

    let shouldSkip: boolean;
    if (run.audience === "user") {
      shouldSkip = text.startsWith("{") || text.startsWith("[{");
    } else {
      shouldSkip =
        ["{", "[", "TASK:", "BUILD THE", "STEP 1:", "READ ", "Successfully"].some((p) =>
          text.startsWith(p),
        ) || text.length < 30;
    }
    if (shouldSkip || text.startsWith("content=")) return;

    const messageType = classifyMessage(text, hasToolCalls, run.audience);

    if (messageType === "thinking") {
      publish({
        type: "AI_THINKING_END",
        _sse_event: "AI_THINKING_END",
        message_id: run.messageId,
        agent_type: run.agentType,
        project_id: projectId,
        thread_id: threadId,
      });
      return;
    }

    publish({
      type: "AI_MESSAGE",
      _sse_event: "AI_MESSAGE",
      content: text,
      agent_type: run.agentType,
      audience: run.audience,
      message_type: messageType,
      message_id: run.messageId,
      project_id: projectId,
      thread_id: threadId,
      timestamp: Date.now() / 1000,
    });

    if (run.audience === "user") {
      publish({
        type: "AI_TOKEN_END",
        _sse_event: "AI_TOKEN_END",
        message_id: run.messageId,
        agent_type: run.agentType,
        project_id: projectId,
        thread_id: threadId,
      });
      // Persist user-facing agent message for chat-history hydration.
      void db
        .insert(chatMessages)
        .values({ project_id: projectId, sender: "agent", content: text.slice(0, 10000) })
        .catch(() => {});
    }
  }
}

// ── Output normalisation ──────────────────────────────────────────────────────

function toolOutputString(output: unknown): string {
  if (output == null) return "";
  if (typeof output === "string") return output.trim();
  if (typeof output === "object") {
    const o = output as Record<string, unknown>;
    if (typeof o.content === "string") return o.content.trim();
    if (Array.isArray(o.content)) {
      return o.content
        .map((b) => (typeof b === "object" && b && typeof (b as Record<string, unknown>).text === "string" ? (b as Record<string, unknown>).text : ""))
        .join("")
        .trim();
    }
  }
  return String(output).trim();
}

function cleanOutput(s: string): string {
  const lc = s.toLowerCase();
  if (lc.startsWith("tool_result_error:")) return s.slice(18).trim() || "Error";
  if (lc.startsWith("error:")) return s.slice(6).trim() || "Error";
  return s;
}

// ── Best-effort AgentActivity persistence (chat-history hydration) ────────────

async function persistActivityStart(
  id: string,
  projectId: string,
  agentType: string,
  toolName: string,
  title: string,
  label: string,
  runId: string | null,
  threadId: string,
): Promise<void> {
  try {
    await db.insert(agentActivities).values({
      id,
      project_id: projectId,
      agent_type: agentType,
      phase_name: agentType || "Unknown",
      phase_title: "",
      thread_id: threadId,
      activity_type: toolName,
      label: label || toolName,
      title: title || "",
      status: "started",
      run_id: runId ?? undefined,
    });
  } catch {
    /* non-fatal */
  }
}

async function persistActivityEnd(
  id: string,
  status: string,
  label: string,
  result: string,
): Promise<void> {
  try {
    const { eq } = await import("drizzle-orm");
    await db
      .update(agentActivities)
      .set({ status, label, result })
      .where(eq(agentActivities.id, id));
  } catch {
    /* non-fatal */
  }
}

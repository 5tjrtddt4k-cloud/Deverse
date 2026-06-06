# Phase 8 — Agent Runtime: async run manager + SSE streaming

> Wires the Phase-7 `createOrchestrator` agent into an async run that streams
> live to the frontend over SSE, matching the exact events `useAgentSSE`
> listens for — so `apps/web` / `deverse_frontend` need **no changes**.
> Source-of-truth spec: the Django `apps/agents` (agent_manager / callbacks /
> crash_recovery / views). Code lives in `apps/api/src/agents/`.

---

## 0. Architecture — NOT a callback-handler port

Django streamed tokens + activity through a LangChain `StreamingCallbackHandler`
(`on_llm_new_token` / `on_tool_start`). LangChain JS v1 has no equivalent
buffering callback path. Phase 8 is a hybrid with **one SSE queue fed by two
producers**:

```
                                   ┌── streamEvents(v2) consumer ──┐
orchestrator.streamEvents(input) ──┤  on_chat_model_stream → AI_TOKEN
                                   │  on_chat_model_end    → AI_MESSAGE / AI_THINKING_END
                                   │                         AI_TOKEN_END / TOKEN_USAGE
                                   │  on_tool_(start|end|error) → ACTIVITY
                                   └───────────────┬───────────────┘
                                                   ▼
ProjectContext.publish_fn = session.publish ──►  AgentSession queue  ──► SSE
   (Phase-7 tools fire AGENT_START/PHASE_START/                          (/api/agents/stream/)
    AGENT_COMPLETE/PHASE_COMPLETE/AGENT_CONTEXT/CANVAS_FRAME_ADDED
    directly + synchronously — a plain side-channel, NOT langgraph "custom")
```

- **Only tokens come from the stream.** Activity lifecycle events ride
  `publish_fn` out-of-band; we do **not** use `streamMode:"custom"` and do **not**
  re-emit publish_fn events from the stream.
- Node is single-loop, so Django's `threading.Lock` + `call_soon_threadsafe`
  fan-out collapses to a synchronous `publish()`. Sub-phases are `Promise`s, not
  threads.

### Why `streamEvents(v2)` (not `streamMode:"messages"`, not v3)

We need the per-tool **ACTIVITY** feed (icons/labels for the status bar +
activity cards) which Django produced from the callback handler — Phase-7 tools
do not emit it. `streamEvents` gives token deltas **and** tool lifecycle in one
iterable, so it cleanly replaces the callback. The installed
`@langchain/core` only supports `streamEvents` **v1/v2** (the prompt's `v3` is
not available here) — we use **v2**. Verified against `@langchain/langgraph@1.3.6`
and `langchain@1.4.4`.

---

## 1. Files (`apps/api/src/agents/`)

| File | Role |
|---|---|
| `session.ts` | `AsyncQueue` (asyncio.Queue equiv), `AgentSession` (monotonic `_id` + reconnect buffer + fan-out), registry (`Map<projectId, AgentSession>`), project-level subscriber queues, `publishToProject`. |
| `events.ts` | `TOOL_DISPLAY_MAP`, `deriveAgentType(tags)`, `getMessageAudience`, `extractTitle`, `classifyMessage` — ports of callbacks.py display/audience logic. |
| `context.ts` | `buildAgentContext` — port of `views.build_agent_context`. |
| `stream-consumer.ts` | The `streamEvents(v2)` → SSE translator (tokens, AI_MESSAGE/THINKING, TOKEN_USAGE, ACTIVITY). |
| `run-manager.ts` | `startAgent`/`stopAgent` + `_runAgent` core: modes (chat/initial/resume), HITL interrupt detection (`getState`), abort-as-stop, checkpoint-clear on error, 2h timeout, 60s session TTL. |
| `crash-recovery.ts` | `markCrashedProjectsAsPaused` — port of crash_recovery.py. |
| `routes.ts` | Hono router mounted at `/api/agents` (SSE + chat/stop/resume + agent status/pause/resume + chat-history). |
| `check.ts` | Offline smoke test (41 assertions) — `bun run agents:check`. |

---

## 2. SSE event ownership (parity with `useAgentSSE`)

| Event | Producer |
|---|---|
| `CONNECTED`, `HEARTBEAT` | SSE endpoint (`routes.ts`) |
| `USER_MESSAGE` | run manager (initial mode) |
| `STATUS` (working/idle) | stream consumer (working on model start) + run manager (idle at completion/stop/error) |
| `AI_TOKEN`, `AI_TOKEN_END`, `AI_MESSAGE`, `AI_THINKING_END`, `TOKEN_USAGE` | stream consumer (audience-gated to the orchestrator for user-facing) |
| `ACTIVITY` | stream consumer (tool lifecycle) |
| `CLARIFICATION_NEEDED` | run manager (post-run `getState` interrupt) |
| `ERROR` | run manager (catch) |
| `AGENT_CONTEXT`, `AGENT_START`, `AGENT_COMPLETE`, `PHASE_START`, `PHASE_COMPLETE`, `CANVAS_FRAME_ADDED` | Phase-7 tools via `publish_fn` (SSE just relays). `CANVAS_FRAME_ADDED` also on the manual scaffold HTTP path (`scaffold.ts`). |

**Critical:** the SSE writer reads the event name from `_sse_event` (NOT
`data.type`, which holds the activity subtype) and unwraps a nested `data` key
like Django's `event.get('data', event)`. Every payload carries `project_id` so
the frontend's stale-project guard passes.

### Agent attribution

The orchestrator is invoked with **no** thread tag; sub-agents are invoked
inside tools with `tags:["thread_id:<sub-thread>"]`. `deriveAgentType(tags)`
maps the most-specific thread tag to an agent type; events with
`agent_type==="orchestrator"` are user-facing, all others internal. This
required a one-line **agent-core fix**: `invokeAgent` built `config.tags` but
dropped them from `agent.invoke()` — now propagated so nested model/tool runs
inherit the tag.

---

## 3. Deviations / deferrals (decisions for this session)

- **Billing — STUBBED.** `TOKEN_USAGE` is emitted from each message's
  `usage_metadata` (cost UI works), but there is **no** cost deduction and **no**
  `CREDIT_EXHAUSTED` gate. Seam: `stream-consumer.ts publishTokenUsage()`.
  Port `token_budget.py` + a balance check here when billing enters OSS scope.
- **Git auto-commit — DEFERRED.** `NEW_COMMIT` / `PUSH_COMPLETE` / `PUSH_FAILED`
  are not produced; the frontend listeners stay dormant (already deferred in
  Phase 7). `USER_PUSH_*` and `LOOP_DETECTED` likewise have no producer yet.
- **Chat image attachments — DEFERRED.** `/chat/` accepts JSON or multipart
  `content`; uploaded image files are not yet persisted to the workspace ref dir,
  and runs are text-only (no multimodal `HumanMessage`).
- **No mid-run `STATUS:idle` per LLM turn.** Django emitted `STATUS idle` on every
  `on_llm_end`; we emit `working` on model start and a single `idle` at run end
  to avoid spinner flicker. Activity/agent events keep the working state live.
- **Final `AI_MESSAGE` from the stream, not the run manager.** The orchestrator's
  final user-facing turn is already streamed (`AI_MESSAGE` + `AI_TOKEN_END`), so
  the run manager only flips `STATUS:idle` — avoids the duplicate Django produced.
- **`recursionLimit`** uses the correct LangGraph-JS camelCase key at the
  top-level invoke (Phase-7 tool configs still carry the inert snake_case
  `recursion_limit`; out of scope to change here).
- **`initial` mode** is implemented in the run manager (artifact wipe +
  checkpoint clear + framed description + `USER_MESSAGE`), reachable via
  `startAgent({ mode:"initial" })`. Auto-dispatch on workspace-ready is a small
  follow-up seam (the chat endpoint covers the `chat` path today).

---

## 3a. Runtime fixes surfaced by live verification (Gemini)

A real `initial` build (Gemini `gemini-2.5-flash`-family via `GOOGLE_API_KEY`)
streamed planning → scaffolding with correct `orchestrator`/`coder` attribution.
Three bugs were fixed in the process:

- **Provider alias** (`config/model.ts`) — Python's `init_chat_model` uses
  `google_genai:`/`google_vertexai:`; the JS universal `initChatModel` registers
  them with hyphens. The default `google_genai:gemini-2.5-flash` failed provider
  inference. Now normalized (Python tests never invoked the model, so it was
  latent).
- **`await streamEvents`** (`run-manager.ts`) — `createAgent.streamEvents()`
  returns a `Promise<AgentRunStream>`; it was consumed without `await`.
- **Bun-native checkpointer** (`runtime/checkpointer.ts`) — `better-sqlite3`'s
  prebuilt addon fails Bun's napi ABI (NODE_MODULE_VERSION 127 vs 137), crashing
  the SQLite checkpointer at first run. Reuse the real `SqliteSaver` but inject a
  `bun:sqlite` db via a thin adapter (shim `.pragma`; map statement `.get()`
  `null → undefined`). Durable WAL checkpoints, zero native deps.

## 4. Done-criteria status

- ✅ Live token-by-token streaming (`streamEvents(v2)` → buffered `AI_TOKEN`).
- ✅ End-to-end build from a description (`initial` mode in the run manager).
- ✅ Stop/resume + clarification (HITL) round-trip (`abort`, `getState`
  interrupt, `Command({resume})`).
- ✅ Restart marks runs paused (`markCrashedProjectsAsPaused` on boot).
- ✅ Frontend receives the same events as today (no frontend change).
- ✅ `bun run --filter '@deverse/api' test` green (db, auth ×16, projects ×18,
  agents ×41).
- ✅ **Live-verified** with Gemini: a real `initial` run streamed `USER_MESSAGE`
  → orchestrator `AI_TOKEN`/`AI_MESSAGE` → planner → `spawn_phase_executor` →
  coder `ACTIVITY` (`scaffold_artifact`/`run_bash`) → `CANVAS_FRAME_ADDED`, with
  `TOKEN_USAGE` and correct orchestrator/coder agent attribution throughout.

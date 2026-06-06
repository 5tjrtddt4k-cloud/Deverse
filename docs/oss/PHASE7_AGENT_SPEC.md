# Phase 7 — Agent System Behavior Spec (extraction)

> STEP 1 deliverable. Faithful extraction of the `feat/bun-monorepo` Django agent code,
> written as the porting contract for `packages/agent-core`. **Replicate, don't redesign:**
> every agent is `langchain.agents.create_agent` (LangChain v1) → JS `createAgent`. LangGraph
> is only the runtime substrate (checkpointer + `interrupt`/`Command`). No hand-built StateGraph.
> Source of truth: the Python files listed per section. JS-parity mismatches flagged inline (⚠️).

---

## 0. Big picture — control flow

```
agent_manager._run_agent  (Phase 8 owns this; Phase 7 must satisfy its contract)
  └─ build ProjectContext (paths, ids, project_type, stack_type, run_id, publish_fn)
  └─ orchestrator = createOrchestrator(project_type, stack_type)        ← createAgent
  └─ orchestrator.invoke({messages:[Human(description)]}, {configurable:{thread_id}, context})
        the orchestrator (one createAgent) calls its TOOLS:
        ├─ invoke_planning_agent ──► planner = createPlannerAgent(...)   ← createAgent (.invoke)
        │      planner may interrupt() → "ask_user" clarification (HITL)
        ├─ spawn_phase_executor(phase, agent_type, task_ids) ──► builder = create<Type>(...)
        │      ← createAgent (.invoke), FRESH thread_id per phase (fresh context window)
        ├─ concurrent_phase_executor ──► Promise.all([spawn(backend), spawn(frontend)])
        └─ orchestrator-level FS/task/scaffold tools (direct)
```

**Agents-as-tools**, not a supervisor graph. The orchestrator is the only agent the runtime
invokes; planner/builders are invoked *imperatively inside tools* via `subAgent.invoke(...)`.
Each sub-agent is a separate `createAgent` with its **own thread_id and its own checkpoint**.

`stack_type` decides the builder set:
- **bun_monorepo** → `coder` (scaffold) + specialist builders (`api_builder`, `web_builder`,
  `dashboard_builder`, `slides_builder`), routed by task-ID prefix, via `spawn_phase_executor`.
- **django_nextjs (legacy)** → `backend` + `frontend`, often via `concurrent_phase_executor`.

---

## 1. ProjectContext — the `contextSchema` payload
Source: `tools/common.py`, built by `views.build_agent_context`.

Passed as `invoke(..., { context })`; **never sent to the LLM**; tools read it via
`ToolRuntime.context` (JS) — Python's `runtime: InjectedRuntime` / `runtime.context`.

| field | type | notes |
|---|---|---|
| `user_id` | str | billing/identity |
| `project_id` | str | |
| `thread_id` | str | mutated per sub-agent (see §6) |
| `workspace_path` | str | `${DEVERSE_WORKSPACE_DIR}/project-{id}/` |
| `backend_path` | str | `workspace/backend/` (legacy) |
| `frontend_path` | str | `workspace/frontend/` (legacy) — bun_monorepo: workspace container `w1_{id}` |
| `artifacts_path` | str | `workspace/deverse_artifacts/` — **planning docs only, never code** |
| `pod_name` `backend_container` `frontend_container` | str | container ids (legacy/cloud) |
| `backend_port` `frontend_port` | int | |
| `project_type` | str | `full_stack_app`\|`frontend_only`\|`data_visualizer`\|`slides` (default `full_stack_app`) |
| `stack_type` | str? | `bun_monorepo` \| `django_nextjs` \| null |
| `resume_answer` | str? | set on HITL resume |
| `run_id` | str? | groups one user-triggered execution |
| `publish_fn` | callable? | routes SSE events in-process; inherited by sub-agents |

Methods (port as helpers `resolvePath(ctx, rel)` / `isPathSafe(ctx, abs)`):
- **`resolve_path`**: `"backend"`→backend_path, `"frontend"`→frontend_path,
  `"deverse_artifacts"`→artifacts_path, `"artifacts/…"`→`workspace/artifacts/…` (bun_monorepo
  real source), `"."`/empty→workspace_path, **anything else → artifacts_path** (safe default).
- **`is_path_safe`**: `realpath` both, `commonpath == workspace_real` (symlink-safe sandbox).

⚠️ **parity flags**
1. **`publish_fn` is a function** — a Zod `contextSchema` would reject it. Decision needed (see §13.A):
   either (a) Zod schema with `publish_fn: z.custom<Fn>()` / loosened validation, or (b) keep data
   in contextSchema and carry the run-scoped emitter via a **module-level run registry keyed by
   project_id/run_id** (tools look it up), or (c) use `config.writer` (the JS-idiomatic custom
   stream). Recommendation: keep parity → **(a) `z.any()`/`z.custom` for publish_fn**, since
   sub-agents must inherit the *same* emitter (matches Python `ctx.publish_fn`).
2. `thread_id` lives in BOTH the context and `config.configurable.thread_id`. Python copies the
   context with a new thread_id before invoking a sub-agent (`ctx.copy(update=...)` /
   `dataclasses.replace`). JS: shallow-clone the context object per sub-agent.

---

## 2. Model selection
Source: `utils/model_config.py` + `config/settings/base.py`.

- Primary: `initChatModel(AGENT_MODEL, { temperature, timeout: 300_000ms, maxRetries: 2 })`.
  `AGENT_MODEL` default = **`google_genai:gemini-2.5-flash`** (settings value; note model_config's
  own in-file default `gemini-2.0-flash` is overridden by settings — settings wins).
- **Temperature is derived from `agent_type`, NOT from the factory arg** (⚠️ see §3):
  `optimizer→0.3`, `planner→0.1`, **everything else (incl. all builders) → 0**.
- Fallbacks via `primary.withFallbacks([...])` (JS `.withFallbacks`):
  - if `ANTHROPIC_API_KEY`: `ANTHROPIC_MODEL_NAME` (default `anthropic:claude-3-5-sonnet-latest`)
  - if `OPENAI_API_KEY`: `OPENAI_MODEL_NAME` (default `openai:gpt-4o-mini`)
  - each fallback: same temperature, timeout 300s, maxRetries 2.

⚠️ JS: `initChatModel` `timeout` is **ms** in JS vs **seconds** in Python (300 → 300000). Verify
provider-prefix syntax (`google_genai:` / `anthropic:` / `openai:`) is accepted by JS
`initChatModel`; the JS pkgs are `@langchain/google-genai` / `@langchain/anthropic` /
`@langchain/openai`. For OSS default we may switch the documented default to Anthropic (the repo's
hero key is `ANTHROPIC_API_KEY`) — **flag as a config decision (§13.B)**, code stays env-driven.

---

## 3. Factory — `create_deverse_agent`
Source: `utils/factory.py`.

```
createDeverseAgent({ promptPath, tools, agentType, temperature?, includePiiProtection? })
  model      = getConfiguredModel(agentType)          // temperature arg is IGNORED here
  systemPrompt = readFile(promptPath) or `You are the ${agentType} agent.`  // graceful fallback
  middleware = buildMiddlewareStack(agentType, includePiiProtection)
  return createAgent({ model, tools, systemPrompt, contextSchema: ProjectContext,
                       checkpointer: getCheckpointer(), middleware })
```

⚠️ **DEAD PARAM (replicate faithfully):** `temperature` is passed by every agent.py
(`planner` passes 0.2, others 0/0.2) but the factory **never uses it** — temperature comes from
`getConfiguredModel(agentType)`. So planner's real temp is **0.1**, not 0.2. Keep the arg for
signature parity but don't wire it (or drop it and document). Prompt loading already exists:
`resolvePrompt`/`getPromptPath` from `@deverse/agent-core` (Phase 6). The `promptPath`→content
read maps to Phase-6's resolver (it already implements the `You are the {agent} agent.` fallback).

---

## 4. Per-agent table
Source: each `*/agent.py`.

| agent_type | prompt key | temp (effective) | PII | tools |
|---|---|---|---|---|
| `orchestrator` | orchestrator | 0 | **yes** | ORCHESTRATOR_TOOLS (§7) — **no ask_user** |
| `planner` | planner | 0.1 | no | FILESYSTEM_TOOLS + ask_user_planner + think + generate_design_system |
| `web_builder` | web_builder | 0 | no | FS + CODE + TASK + WORKSPACE + spawn/concurrent |
| `api_builder` | api_builder | 0 | no | FS + CODE + TASK + WORKSPACE + spawn/concurrent |
| `dashboard_builder` | dashboard_builder | 0 | no | FS + CODE + TASK + WORKSPACE + spawn/concurrent |
| `slides_builder` | slides_builder | 0 | no | FS + CODE + TASK + WORKSPACE + spawn/concurrent |
| `coder` | coder | 0 | no | FS + CODE + TASK + WORKSPACE + spawn/concurrent |
| `backend` (legacy) | backend | 0 | no | FS + CODE + TASK |
| `frontend` (legacy) | frontend | 0 | no | FS + CODE + TASK |

`createOrchestrator/createPlannerAgent/create<Builder>(project_type="…", stack_type=None)` —
each resolves its prompt via `getPromptPath(agentKey, project_type, stack_type)`.
**Orchestrator deliberately has no `ask_user`** — all clarification routes through the planner
(avoids popup conflicts).

---

## 5. Middleware stack
Source: `utils/middleware_config.py`. Built per agent_type, in THIS order:

1. **PII (orchestrator only / `includePiiProtection`)** — two layers:
   - `piiMiddleware("email", { strategy:"redact", applyToInput:true })`
   - `piiMiddleware("api_key", { detector: /(sk-[a-zA-Z0-9]{32,}|AKIA[A-Z0-9]{16}|ghp_[a-zA-Z0-9]{36}|AIza[a-zA-Z0-9]{35})/, strategy:"redact", applyToInput:true })`
2. `modelRetryMiddleware({ maxRetries:3, backoffFactor:2.0, initialDelayMs:1000 })`  (Python `initial_delay=1.0`s)
3. `modelCallLimitMiddleware({ threadLimit, runLimit, exitBehavior:"end" })`
4. `toolCallLimitMiddleware({ threadLimit, runLimit, exitBehavior:"error" })`
5. `contextEditingMiddleware({ edits:[ new ClearToolUsesEdit({ triggerTokens, keep, clearToolInputs:false, placeholder:"[output cleared to save context]" }) ] })`
6. **bash limit (backend/frontend only, when `bash_thread_limit` present)** —
   `toolCallLimitMiddleware({ toolName:"run_bash", threadLimit:bash_thread_limit, exitBehavior:"error" })`

**Limits** (`AGENT_LIMITS`, env-overridable; builders/coder fall through to the orchestrator block):

| agent | model_thread | model_run | tool_thread | tool_run | bash_thread |
|---|---|---|---|---|---|
| orchestrator (+ all builders/coder via fallback) | 100 | 50 | 200 | 50 | — |
| planner | 50 | 25 | 200 | 50 | — |
| backend | 200 | 200 | 500 | 200 | 100 |
| frontend | 200 | 200 | 500 | 200 | 100 |

**ContextEditing trigger/keep**: orchestrator `100000/10`, planner `80000/8`,
backend `60000/5`, frontend `60000/5`, **default (builders/coder) `80000/5`**.

⚠️ **parity flags (verify against installed types in STEP 2):**
- `ClearToolUsesEdit`: Python `trigger=` → **JS `triggerTokens=`**; `clear_tool_inputs` → `clearToolInputs`.
- `modelRetryMiddleware`: Python `initial_delay` (s) → **JS `initialDelayMs` (ms)**.
- `piiMiddleware`: **per-type, positional type first** (JS) vs Python `PIIMiddleware(type, …)`.
  Confirm JS supports a **custom `detector` regex** + `applyToInput` + `strategy:"redact"`.
- `exitBehavior` values `"end"` / `"error"` — confirm JS enum spelling.
- If any knob is missing in the JS built-in, write a thin custom middleware via `createMiddleware`.
- StreamingCallbackHandler (token streaming/activity) is **Phase 8**, not middleware.

---

## 6. Sub-agent invocation + HITL (the hard part)
Source: `tools/orchestrator_tool.py` `_get_agent_config` + `_invoke_agent`, `tools/clarification.py`.

### 6.1 `_get_agent_config(ctx, agent_type)` → `(config, ctx')`
- thread_id = `"{agent_type}-{project_id}"` (planner: `planner-{id}`).
- clone ctx with new thread_id (JS: `{...ctx, thread_id}`).
- `config = { configurable:{ thread_id, project_id }, recursionLimit:300, tags:[`thread_id:${thread_id}`] }`
  (callbacks are Phase 8). `recursion_limit` 300 (planner/orchestrator) / **500** (phase executors).
- if `ctx.resume_answer` → put it in `configurable.resume_answer`.
- **emits `AGENT_CONTEXT`** event (via publish_fn): all paths + ids + `source_thread`.

### 6.2 `_invoke_agent(agent, message, config, ctx)` → string|ToolResult
Wraps `subAgent.invoke(...)` with retry + circuit-breaker + interrupt handling.

- **circuit breaker** (`utils/retry.py` global `model_circuit_breaker`): if open → throw `CircuitOpenError`.
- **resume path**: if `configurable.resume_answer` present → `agent.invoke(new Command({resume: answer}), {config, context})` (pop it so nested calls don't reuse).
- **normal path** (loop, max_retries=5): `agent.invoke({messages:[Human(message)]}, {config, context})`.
  - `message` may be a **string OR multimodal content blocks** (text + `image_url` data-URIs) — pass straight into `HumanMessage(content)`.
  - between retries: exponential backoff w/ jitter, honoring `Retry-After` if present (cap 120s).
  - error classification via `wrapModelError` → `RateLimitError`/`ModelTimeoutError`/`ServiceUnavailableError` (retryable, record CB failure) vs `AuthenticationError`/other (return `ToolResult.error(code=…)`). `"model output must contain"` → retry.
- **interrupt handling (clarification bubbling):** if result has `__interrupt__` whose
  `value.type === "clarification"` → call **`interrupt(interrupt_data)`** (bubbles to the
  ORCHESTRATOR graph + checkpoints it). On orchestrator resume, that `interrupt()` *returns* the
  user's answer → forward via `agent.invoke(new Command({resume: answer}), …)`; if the sub-agent
  asks **another** question, `interrupt()` again. (Also handle a thrown `GraphInterrupt` — re-raise.)
- **result extraction**: walk messages in reverse; prefer last meaningful `AIMessage.content`
  (skip lines starting `REQUIREMENTS:`/`BUILD THE`/`TASK:`/`STEP 1:`), else last `ToolMessage`
  content; detect `MALFORMED_FUNCTION_CALL` / soft model failure / rate-limit strings →
  `ToolResult.error(status=RETRY)` / record CB failure. `_extract_summary_text`: parse
  `[{'type':'text','text':…}]`, truncate >2000 chars.

### 6.3 Clarification tool (`create_ask_user_tool(source_agent)`)
`ask_user(question, option_a, option_b, option_c)`:
```
response = interrupt({
  type: "clarification", source_agent,
  question,
  options: [ {key:"A",label:option_a}, {key:"B",label:option_b},
             {key:"C",label:option_c}, {key:"D",label:"Other",is_other:true} ],
})
return ToolResult.ok(String(response), { question })   // runs only after resume
```
Only the planner gets it (`ask_user_planner`). `interrupt` MUST propagate — never catch it.

### 6.4 End-to-end HITL path
sub-agent `ask_user` `interrupt()` → sub `.invoke` returns `__interrupt__` → orchestrator tool
re-`interrupt()` → orchestrator `.invoke` returns `__interrupt__` → **agent_manager publishes
`CLARIFICATION_NEEDED`** (Phase 8) → user answers (`/resume/`) → orchestrator `.invoke(Command(resume))`
→ tool's `interrupt()` returns answer → `subAgent.invoke(Command(resume))` → sub continues.
**Requires the checkpointer** (state persisted per thread_id across the pause).

⚠️ Verify in JS: imperative `subAgent.invoke()` returns `{ __interrupt__: [...] }` (with checkpointer)
rather than throwing — the Python code handles BOTH; mirror that. `interrupt`/`Command` from `@langchain/langgraph`.

---

## 7. Tools — contracts
All tools: `@tool`, second arg `ToolRuntime` (JS) → `runtime.context` (ProjectContext). Return
`ToolResult` (port `utils/tool_result.py`: `{success,data,error_message,error_code,status,metadata}`
+ `.ok()/.error()/.retry()`; `__str__` → data or `Error: …`). `InjectedToolArg` does not exist in
JS — drop it; the runtime is the 2nd positional `config`.

### 7.1 Filesystem (`tools/file_system.py`) — `FILESYSTEM_TOOLS`
`list_files(path=".", max_depth=3)` · `read_file(path, offset=0, limit=2000)` ·
`write_file(path, content, try_reason*, is_retry=False)` ·
`write_multiple_files(files:[{path,content}], try_reason*)` ·
`edit_file(path, new_string, start_line, end_line, try_reason*, old_string?, replace_all=False, is_retry=False)` ·
`multi_edit_file(path, edits:[{new_string,start_line,end_line,old_string?}], try_reason*)` ·
`search_files(pattern, path=".")` · `read_multiple_files(paths[≤5])` · `view_file_outline(path)` (Python-AST; ⚠️ likely **drop/skip** in JS or make TS-aware — generated apps are TS).
Key behaviors to keep: `try_reason` **required** (error `MISSING_TRY_REASON`); sandbox via
`resolve_path`+`is_path_safe` (`PATH_TRAVERSAL`); `EXCLUDED_DIRS` (node_modules/.git/.next/dist/…);
500-item / 30-files-per-dir / 2000-line caps; protected files (`__deverse_preload.*`,
`next.config.*` → must use edit, not overwrite); `atomic_write`; line-based + normalized-whitespace
string matching for edits; edits applied **descending by start_line**.
⚠️ `atomic_write` = `apps/files/utils.atomic_write` (write-temp-then-rename). The new repo's files
service (Phase 4) should already have an atomic writer — reuse it.

### 7.2 Code (`tools/code_tools.py`) — `CODE_TOOLS = [run_bash]`
`run_bash(command, try_reason*, target="backend", timeout=120, is_retry=False)`. Python runs
inside the container via `PodmanService.exec_command`; **new repo → route through the Sandbox seam
`sandbox.exec(projectId, cmd)`** (Phase 5). Keep: smart error parsing (`_parse_build_errors` →
nextjs/eslint/django/smart-truncate, 5000-char cap), frontend dev-server restart after install
(⚠️ sandbox-specific — adapt or drop), local-allowlist fallback when no container (allowlist:
python/npm/pip/uv/bun/node/git/…). `MISSING_TRY_REASON` enforced.

### 7.3 Task (`tools/task_tools.py`) — `TASK_TOOLS`
`update_task_status(task_id, status="complete", task_text?)` + `batch_update_tasks(updates:[{task_id,status}])`.
Edit `deverse_artifacts/tasks.md`: markers `pending→[ ]`, `in_progress→[/]`, `complete→[x]`;
match `[B1-01]`-style IDs (regex), fuzzy text fallback (difflib) for `task_text`; atomic write;
progress count. **Emits `PHASE_START` (in_progress) / `PHASE_COMPLETE` (complete)** via publish_fn
with `{task_id, phase_title (parsed desc), timestamp}`.

### 7.4 Design (`tools/design_tools.py`) — `generate_design_system(style_description, project_type="web_app")`
One-shot LLM chain (`getConfiguredModel("planner")` → `DESIGNER_SYSTEM_PROMPT` (the long
"Anti-AI / D1" template, port verbatim) → write `deverse_artifacts/ui_design_system.md`). Not used
when a theme preset is active. ⚠️ JS: `ChatPromptTemplate | model | StrOutputParser` →
`model.invoke([System, Human])` then `.text`; keep the system prompt byte-identical.

### 7.5 Workspace (`tools/workspace_tools.py`) — `WORKSPACE_TOOLS`
`scaffold_artifact(artifact_type, name)` + `read_project_context()`. **New repo: thin wrappers over
the Sandbox seam** — Phase 5 already implements both:
- `scaffold_artifact` → `sandbox.scaffoldArtifact(projectId, type, name)` (clone template, port
  alloc, install, dev server, register deverse.json). Keep input validation (type ∈
  webapp/api/dashboard/slides; kebab `^[a-z][a-z0-9-]*$`; dup check; `stack_type==bun_monorepo`
  guard). Canvas-frame creation + preview-URL + `CANVAS_FRAME_ADDED` already live in
  `apps/api scaffoldArtifactForProject` (Phase 5) — the tool calls that orchestration.
- `read_project_context` → `getProjectContext(projectId)` (Phase 5) → format the artifact/file summary.

### 7.6 `think(thought)` (`tools/common.py`) — returns `"Thought recorded. Proceed with your plan."`

---

## 8. Orchestrator tools (`ORCHESTRATOR_TOOLS`)
`[ invoke_planning_agent, get_project_structure, spawn_phase_executor, concurrent_phase_executor,
   think, read_file, list_files, edit_file, write_file, multi_edit_file, write_multiple_files,
   update_task_status, scaffold_artifact, read_project_context ]`

### 8.1 `invoke_planning_agent(user_requirements, instructions="")`
- builds planner (`createPlannerAgent(project_type, stack_type)`), composes a big **message**:
  - **new-project** mode (no `tasks.md`): demand all 4 files (Overview.md, specs/API_SPEC.md,
    specs/UI_SPECS.md, tasks.md); **bun_monorepo** appends the artifact-architecture block
    (specialist builders + task-ID scheme `[SETUP-01]/[APP-api-01]/[APP-webapp-01]/…`,
    one artifact type per phase); **frontend_only** appends the no-backend note (3 files, no API_SPEC);
    **theme preset** appends the "don't call generate_design_system / globals.css preconfigured" block
    (reads `Project.theme_id` + `themes/manifest.json`).
  - **follow-up** mode (`tasks.md` exists): instruct to READ existing tasks/specs, APPEND new phases
    (never overwrite `[x]`/`[/]`), update specs.
- `_get_agent_config(ctx,"planner")` → `_invoke_agent`.
- post-process: if result contains "Clarification needed" → return the "PLANNER IS ASKING…STOP here"
  guard string; if `tasks.md` now exists → append explicit **routing next-steps** (bun_monorepo:
  builder routing by task-ID prefix; legacy: backend/frontend phases) telling the orchestrator to
  read tasks.md and call `spawn_phase_executor` per phase; if missing → `ToolResult.error(TASKS_NOT_CREATED)`.

### 8.2 `spawn_phase_executor(phase_name, agent_type, task_ids[*], display_title="", context_files?, instructions="")`
- validate `task_ids` non-empty (flatten nested lists) → else `MISSING_TASK_IDS`.
- map `agent_type` → builder factory (web_builder/api_builder/slides_builder/dashboard_builder/
  coder/backend/frontend) → else `INVALID_AGENT_TYPE`.
- **fresh** thread_id `phase{n}_{agent_type}_{project_id}`; `recursionLimit:500`.
- **emit `AGENT_START`** (phase_name, phase_number, agent_type, task_ids, display_title, run_id).
- pause check: if `Project.agent_paused` → `ToolResult.error(PROJECT_PAUSED)` (⚠️ new repo: read
  paused flag from DB/run registry).
- theme detection (frontend + `Project.theme_id`) → pre-read `globals.css`, build theme_context.
- default `context_files` by agent_type (backend: API_SPEC+Overview; coder/default: UI+API+Overview+ui_design_system; theme-active: drop ui_design_system).
- pre-read context files (`specs/` for API_SPEC/UI_SPECS, else artifacts root) + full `tasks.md` +
  previous phase summary (`summaries/phase{n-1}_{agent}.md`, ≤1000 chars) → assemble the phase
  message (assigned task-IDs block, "don't read specs—already provided", "mark in_progress/complete").
- **frontend ref-image passthrough**: if `frontend_path/public/images/ref/*` images exist, attach up
  to 5 as multimodal `image_url` blocks + "REPRODUCTION MODE" preamble.
- `_invoke_agent`; on transient `ToolResult(status=RETRY)` → resume once on the SAME thread; on
  failure → write `.continue-here.md`, `ToolResult.error(PHASE_FAILED_AFTER_RESUME / PHASE_FAILED)`.
- on success: write `summaries/phase{n}_{agent}.md`, append `EXECUTION_LOG.md` row, **auto-commit +
  optional push** (⚠️ depends on git service + `Project.github_auto_push`; new repo has Phase-4 git
  — wire or defer with a flag), emit `NEW_COMMIT`/`PUSH_COMPLETE`/`PUSH_FAILED`.
- always emit **`AGENT_COMPLETE`** (phase_name, agent_type, status ✅/❌, result≤500, source_thread).

### 8.3 `concurrent_phase_executor(phase_name, backend_task_ids, frontend_task_ids, …)`
Legacy django_nextjs. Runs backend+frontend **in parallel** — Python `ThreadPoolExecutor(2)`,
timeout 1800s, calling `spawn_phase_executor.func`. **JS → `Promise.all([spawnCore(backend),
spawnCore(frontend)])`** with a 30-min race timeout. Factor `spawn_phase_executor`'s body into a
plain async `spawnPhaseCore(...)` that both the tool and this call (mirrors `.func` bypass).
Returns combined summary or `PHASE_PARTIAL_FAILURE`/`CONCURRENT_TIMEOUT`/`CONCURRENT_EXEC_ERROR`.

### 8.4 `get_project_structure()` — `os.walk` depth≤2 listing of workspace.

---

## 9. Checkpointer
Source: `utils/checkpointer.py`. Python = `PostgresSaver`, thread-local (per-OS-thread psycopg
conn) for concurrent phase writes; `setup()` once; `clear_thread_checkpoint(thread_id)` deletes
checkpoints/blobs/writes before `initial` runs.

**Phase 7 → `SqliteSaver` (`@langchain/langgraph-checkpoint-sqlite`)**, Postgres deferred to cloud.
⚠️ Concurrency note: JS `concurrent_phase_executor` runs two `invoke()` **Promises on one event
loop** (not OS threads); a single SqliteSaver is fine (sync writes serialize) — the Python
thread-local rationale doesn't transfer. Provide `clearThreadCheckpoint(threadId)` (delete rows for
that thread) for `initial` mode. One shared checkpointer instance for all agents (orchestrator +
sub-agents) so HITL state persists across the orchestrator↔sub-agent boundary.

---

## 10. retry.py (used by `_invoke_agent`)
Port `wrapModelError` (pattern→`RateLimit/Timeout/ServiceUnavailable/Authentication`),
`getRetryAfterDelay`, `exponentialBackoff(attempt, base=1, max=60, jitter)`, and the global
`CircuitBreaker` (`failure_threshold=5, reset_timeout=60s, half_open_successes=2`,
states CLOSED/OPEN/HALF_OPEN). **Two retry layers coexist** (replicate both): `modelRetryMiddleware`
(per model call inside an agent) + `_invoke_agent`'s loop + circuit breaker (per sub-agent invoke).

---

## 11. Events emitted by Phase-7 code (via `publish_fn`)
Each event dict carries **both `type` and `_sse_event`** (same value). ⚠️ **Critical SSE-name
collision fix:** the SSE layer (Phase 8) reads the event name from `_sse_event`, because `data.type`
(e.g. `"planning"`) would otherwise overwrite the SSE `event:` name and the frontend's
`addEventListener("ACTIVITY")` would never fire. Phase 7 tools must set `_sse_event`.

| event | emitted by | key payload |
|---|---|---|
| `AGENT_CONTEXT` | `_get_agent_config` (planner) | all paths/ids, `source_thread` |
| `AGENT_START` | spawn_phase_executor (begin) | phase_name, phase_number, agent_type, task_ids, display_title, run_id, source_thread |
| `AGENT_COMPLETE` | spawn_phase_executor (end) | phase_name, agent_type, status, result≤500, source_thread |
| `PHASE_START` / `PHASE_COMPLETE` | task_tools | task_id, phase_title, timestamp |
| `NEW_COMMIT`/`PUSH_COMPLETE`/`PUSH_FAILED` | spawn (auto-commit) | repo, message/error |
| `CANVAS_FRAME_ADDED` | scaffold (via apps/api Phase 5) | frame fields |

(`AI_TOKEN`/`AI_TOKEN_END`/`ACTIVITY`/`USER_MESSAGE`/`AI_MESSAGE`/`STATUS`/`CLARIFICATION_NEEDED`/
`CREDIT_EXHAUSTED`/`CONNECTED`/`HEARTBEAT` are **Phase 8** — callbacks + agent_manager.)

---

## 12. Edge cases / behaviors to preserve
- **Stop/pause:** spawn_phase_executor checks `agent_paused` before each phase → skips with
  `PROJECT_PAUSED`. (Run-cancellation + `lastStoppedAt` are Phase 8.)
- **Crash recovery:** `.continue-here.md` on phase failure; corrupt-checkpoint clear on agent failure
  (`clear_thread_checkpoint`) — the broader "mark running→paused on boot" is Phase 8.
- **Multimodal:** initial message + frontend phase messages may be content-block arrays (images).
- **`initial` mode:** clears checkpoint + wipes `deverse_artifacts/` so the planner doesn't see a
  stale `tasks.md` (else it goes "follow-up").
- **StructuredTool `.func`:** Python calls `spawn_phase_executor.func` to bypass the wrapper → in JS
  factor a plain `spawnPhaseCore()` shared by the tool + concurrent executor.
- **`view_file_outline`** is Python-AST-only → drop or make TS-aware (generated apps are TS/TSX).
- **Dead code (skip):** `context_compression.auto_compress_if_needed` (unreferenced),
  `token_budget` (billing; Phase 8 via callbacks), tenacity branch, deprecated `invoke_*_builder`.

---

## 13. Decisions to confirm before porting
- **A. `publish_fn` transport.** Recommend keeping it on the context (`z.any()`/loosened
  contextSchema) so sub-agents inherit the same emitter — exact Python parity. Alt: a run registry
  keyed by project_id. (Phase 8 owns the actual SSE sink; Phase 7 just needs the seam.) **Which?**
- **B. Default model.** Python default `google_genai:gemini-2.5-flash` w/ Anthropic+OpenAI
  fallbacks. For OSS, keep Gemini default, or flip the documented default to
  `anthropic:claude-…` (repo's hero key)? Code stays env-driven either way.
- **C. Git auto-commit/push after phases.** Wire to the Phase-4 git package now, or land it behind
  a flag and defer (keep the summary/EXECUTION_LOG writes, skip commit/push)?
- **D. Scope check:** Phase 7 = agents + tools + factory + middleware + checkpointer + HITL, exercised
  via a thin local test harness (build an app from a description). The SSE endpoint, async run
  manager, token streaming, and crash-recovery-on-boot are **Phase 8** — agreed?

---

## 14. Proposed file layout (`packages/agent-core/src/`)
```
graph/            factory.ts  orchestrator.ts  planner.ts  builders.ts  (createAgent wiring)
tools/            file-system.ts  code.ts  task.ts  design.ts  clarification.ts
                  orchestrator.ts (invoke_planning_agent/spawn/concurrent)  workspace.ts  common.ts(think)
context.ts        ProjectContext schema + resolvePath/isPathSafe + ToolResult
config/           model.ts (getConfiguredModel)  middleware.ts (buildMiddlewareStack)  limits.ts
runtime/          checkpointer.ts (SqliteSaver)  retry.ts (CircuitBreaker, wrapModelError)
index.ts          export createOrchestrator(project_type, stack_type) + helpers
```
(prompts + resolver already in `src/prompts/` + `src/prompt-resolver.ts` from Phase 6.)

---

## 15. Intentional deviations from the Python source (as built)

The Python `feat/bun-monorepo` branch still carried `django_nextjs`-era code. The OSS
port drops the parts that are **provably unreachable** in this repo, because earlier
phases already locked the product to bun_monorepo:

- **`stack_type`** is pinned by the contract: `ProjectSchema.stackType = z.literal("bun_monorepo")`
  (Phase 2). A `django_nextjs` project cannot be created.
- The **sandbox** (Phase 5) only scaffolds the bun-monorepo workspace + the 4 artifact
  types (webapp/api/dashboard/slides). There is no Django/Next workspace or container.

So the following were **not ported** (keeping them would be the only place in the new
codebase pretending django_nextjs exists):

| Dropped | Reason |
|---|---|
| `createBackendAgent` (`backend`) | legacy django_nextjs builder — unreachable |
| `createFrontendAgent` (`frontend`) | legacy django_nextjs builder — unreachable |
| `concurrent_phase_executor` | only ever spawned `backend`+`frontend` in parallel |

**Kept:** `coder` (the Phase-1 scaffolder, `SETUP-xx` → `scaffold_artifact`) + the 4
specialist builders + planner + orchestrator. `spawn_phase_executor` remains the single
routing path (one artifact type per phase, sequential).

**Left in place (inert, decision A1):** the Phase-6 `backend/` + `frontend/` `prompt.md`
files. They're harmless markdown; `resolvePrompt` already falls back gracefully and no
agent references them now.
```

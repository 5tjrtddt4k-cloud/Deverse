// Smoke test for the Phase 8 agent runtime: the SSE plumbing (queue, session
// fan-out, registry), the streamEvents→SSE translation (stream-consumer), the
// event helpers, crash recovery, and a live SSE endpoint round-trip. Does NOT
// invoke a real model — it feeds a synthetic streamEvents(v2) iterable so the
// translation is verified deterministically and offline.

import { eq } from "drizzle-orm";
import { app } from "../index";
import { db } from "../db/client";
import { users, projects, chatMessages } from "../db/schema";
import { generateSseToken } from "../auth/jwt";

import {
  AsyncQueue,
  AgentSession,
  TIMEOUT,
  setSession,
  getSession,
  subscribeProject,
  unsubscribeProject,
  publishToProject,
  type SseEvent,
} from "./session";
import { deriveAgentType, getMessageAudience, extractTitle, getToolDisplay, classifyMessage } from "./events";
import { consumeAgentStream } from "./stream-consumer";
import { markCrashedProjectsAsPaused } from "./crash-recovery";

let passed = 0;
function assert(cond: boolean, label: string) {
  if (!cond) throw new Error(`FAILED: ${label}`);
  passed++;
  console.log(`✓ ${label}`);
}

// Minimal async-iterable over a fixed list (a fake streamEvents stream).
async function* fakeStream(events: unknown[]): AsyncIterable<unknown> {
  for (const e of events) yield e;
}

try {
  // ── AsyncQueue ──────────────────────────────────────────────────────────────
  {
    const q = new AsyncQueue(3);
    q.put({ type: "A" });
    const first = await q.get(50);
    assert(first !== TIMEOUT && (first as SseEvent).type === "A", "AsyncQueue delivers buffered item");
    const t0 = Date.now();
    const to = await q.get(40);
    assert(to === TIMEOUT && Date.now() - t0 >= 35, "AsyncQueue returns TIMEOUT after the timeout");

    // Waiter resolved by a later put().
    const pending = q.get(500);
    q.put({ type: "B" });
    const got = await pending;
    assert(got !== TIMEOUT && (got as SseEvent).type === "B", "AsyncQueue wakes a blocked getter on put");

    // maxSize drop-oldest.
    q.put({ type: "1" }); q.put({ type: "2" }); q.put({ type: "3" }); q.put({ type: "4" });
    const a = (await q.get(10)) as SseEvent;
    assert(a.type === "2", "AsyncQueue drops oldest past maxSize");
  }

  // ── AgentSession: monotonic _id, fan-out, replay ─────────────────────────────
  {
    const session = new AgentSession("proj-test", "run-1");
    const sub = session.subscribe();
    session.publish({ type: "X", _sse_event: "X" });
    session.publish({ type: "Y", _sse_event: "Y" });
    const e1 = (await sub.get(50)) as SseEvent;
    const e2 = (await sub.get(50)) as SseEvent;
    assert(e1._id === 1 && e2._id === 2, "AgentSession assigns monotonic _id");
    assert(typeof e1._ts === "number", "AgentSession stamps _ts");

    // Late subscriber replays the buffer.
    const replayQ = new AsyncQueue();
    session.replay(replayQ, 1); // after id 1 → only id 2
    const r = (await replayQ.get(50)) as SseEvent;
    assert(r._id === 2 && replayQ.size === 0, "AgentSession.replay honours lastEventId");
  }

  // ── Registry + project-level fan-out ─────────────────────────────────────────
  {
    const session = new AgentSession("proj-reg", "run-reg");
    setSession(session);
    assert(getSession("proj-reg") === session, "registry stores + returns the session");

    const q = subscribeProject("proj-reg");
    session.publish({ type: "PING", _sse_event: "PING" });
    const got = (await q.get(50)) as SseEvent;
    assert(got.type === "PING", "session.publish fans out to project subscribers");

    // publishToProject with NO active session still reaches subscribers.
    const q2 = subscribeProject("proj-nosession");
    publishToProject("proj-nosession", { type: "Z", _sse_event: "Z" });
    const z = (await q2.get(50)) as SseEvent;
    assert(z.type === "Z", "publishToProject reaches subscribers without an active session");
    unsubscribeProject("proj-nosession", q2);

    unsubscribeProject("proj-reg", q);
    publishToProject("proj-reg", { type: "AFTER", _sse_event: "AFTER" });
    const afterTimeout = await q.get(30);
    assert(afterTimeout === TIMEOUT, "unsubscribeProject stops delivery");
  }

  // ── Event helpers ────────────────────────────────────────────────────────────
  {
    assert(deriveAgentType(undefined) === "orchestrator", "deriveAgentType: no tags → orchestrator");
    assert(
      deriveAgentType(["thread_id:planner-550e8400-e29b-41d4-a716-446655440000"]) === "planner",
      "deriveAgentType: planner sub-thread",
    );
    assert(
      deriveAgentType(["thread_id:phase2_api_builder_550e8400-e29b-41d4-a716-446655440000"]) === "api_builder",
      "deriveAgentType: phase builder thread",
    );
    assert(getMessageAudience("orchestrator") === "user", "audience: orchestrator → user");
    assert(getMessageAudience("api_builder") === "orchestrator", "audience: builder → internal");
    assert(getToolDisplay("write_file").icon === "✨", "tool display map: write_file");
    assert(getToolDisplay("nonexistent").type === "tool_running", "tool display map: default fallback");
    assert(extractTitle("read_file", { path: "src/a/b.ts" }) === "b.ts", "extractTitle: basename of path");
    assert(classifyMessage("Let me build this", true, "user") === "status", "classify: status opener + tools");
    assert(classifyMessage("The widget is broken", true, "user") === "thinking", "classify: non-opener + tools → thinking");
    assert(classifyMessage("All done.", false, "user") === "response", "classify: no tools → response");
  }

  // ── stream-consumer: streamEvents(v2) → SSE translation ──────────────────────
  {
    const out: SseEvent[] = [];
    const publish = (e: SseEvent) => out.push(e);
    const orchTags: string[] = []; // orchestrator = no thread tag

    const events = [
      { event: "on_chat_model_start", name: "model", run_id: "llm1", tags: orchTags, data: {} },
      // 7 tokens → should flush at least once by count (>=6).
      ...["He", "llo", " ", "wor", "ld", "!", "."].map((t) => ({
        event: "on_chat_model_stream",
        name: "model",
        run_id: "llm1",
        tags: orchTags,
        data: { chunk: { content: t } },
      })),
      {
        event: "on_chat_model_end",
        name: "model",
        run_id: "llm1",
        tags: orchTags,
        data: {
          output: {
            content: "All set — your app is ready.",
            tool_calls: [],
            usage_metadata: { input_tokens: 10, output_tokens: 5, total_tokens: 15 },
            response_metadata: { model_name: "test-model" },
          },
        },
      },
      // A tool run by a sub-agent (api_builder).
      {
        event: "on_tool_start",
        name: "write_file",
        run_id: "tool1",
        tags: ["thread_id:phase1_api_builder_550e8400-e29b-41d4-a716-446655440000"],
        data: { input: { path: "src/index.ts" } },
      },
      {
        event: "on_tool_end",
        name: "write_file",
        run_id: "tool1",
        tags: ["thread_id:phase1_api_builder_550e8400-e29b-41d4-a716-446655440000"],
        data: { output: { content: "Successfully wrote src/index.ts" } },
      },
    ];

    await consumeAgentStream(fakeStream(events), {
      projectId: "proj-stream",
      threadId: "proj-stream",
      runId: "run-stream",
      publish,
    });

    const types = out.map((e) => e._sse_event);
    assert(types.includes("AI_TOKEN"), "stream: emits AI_TOKEN");
    assert(out.some((e) => e._sse_event === "STATUS" && e.status === "working"), "stream: STATUS working on model start");
    const tokenText = out.filter((e) => e._sse_event === "AI_TOKEN").map((e) => e.token).join("");
    assert(tokenText === "Hello world!.", "stream: AI_TOKEN text reassembles in order");
    const aiMsg = out.find((e) => e._sse_event === "AI_MESSAGE");
    assert(!!aiMsg && aiMsg.audience === "user" && aiMsg.message_type === "response", "stream: AI_MESSAGE (user/response)");
    assert(out.some((e) => e._sse_event === "AI_TOKEN_END"), "stream: AI_TOKEN_END after user message");
    const usage = out.find((e) => e._sse_event === "TOKEN_USAGE");
    assert(!!usage && usage.total_tokens === 15 && usage.model === "test-model", "stream: TOKEN_USAGE from usage_metadata");
    const act = out.filter((e) => e._sse_event === "ACTIVITY");
    assert(act.length === 2, "stream: ACTIVITY start + end");
    assert(act[0]!.agent_type === "api_builder" && act[0]!.status === "running", "stream: ACTIVITY attributed to api_builder");
    assert(act[1]!.status === "complete" && act[1]!.icon === "✅", "stream: ACTIVITY completion");
    assert(out.every((e) => e.project_id === "proj-stream"), "stream: every payload carries project_id (frontend guard)");
  }

  // ── Sub-agent tokens are NOT streamed to the user ────────────────────────────
  {
    const out: SseEvent[] = [];
    const subTags = ["thread_id:planner-550e8400-e29b-41d4-a716-446655440000"];
    const events = [
      { event: "on_chat_model_start", name: "model", run_id: "s1", tags: subTags, data: {} },
      { event: "on_chat_model_stream", name: "model", run_id: "s1", tags: subTags, data: { chunk: { content: "internal" } } },
      { event: "on_chat_model_end", name: "model", run_id: "s1", tags: subTags, data: { output: { content: "Internal planner note that is long enough.", tool_calls: [] } } },
    ];
    await consumeAgentStream(fakeStream(events), { projectId: "p", threadId: "p", runId: "r", publish: (e) => out.push(e) });
    assert(!out.some((e) => e._sse_event === "AI_TOKEN"), "stream: no AI_TOKEN for sub-agent (audience=internal)");
    const m = out.find((e) => e._sse_event === "AI_MESSAGE");
    assert(!!m && m.audience === "orchestrator", "stream: sub-agent AI_MESSAGE marked internal");
    assert(!out.some((e) => e._sse_event === "AI_TOKEN_END"), "stream: no AI_TOKEN_END for sub-agent");
  }

  // ── Crash recovery (against the migrated test DB) ────────────────────────────
  {
    const n = await markCrashedProjectsAsPaused();
    assert(typeof n === "number", "crash recovery runs and returns a count");
  }

  // ── Live SSE endpoint round-trip + auth + crash-recovery pause ───────────────
  {
    // Seed a user + a ready project with chat history.
    const email = `agent-check-${Date.now()}@deverse.local`;
    const [user] = await db
      .insert(users)
      .values({ email, password: "x", full_name: "Agent Check", is_active: true })
      .returning();
    const [project] = await db
      .insert(projects)
      .values({
        user_id: user!.id,
        project_type: "full_stack_app",
        stack_type: "bun_monorepo",
        name: "Check",
        description: "A todo app",
        status: "ready",
        frontend_port: 3000,
        updated_at: new Date().toISOString(),
      })
      .returning();
    await db.insert(chatMessages).values({ project_id: project!.id, sender: "user", content: "hi" });

    // SSE requires auth — no token → 401.
    const unauth = await app.request(`/api/agents/stream/?project_id=${project!.id}`);
    assert(unauth.status === 401, "SSE: 401 without a token");

    // With a valid SSE token, connect and read the CONNECTED frame, then an event
    // published mid-stream onto the project queue.
    const token = await generateSseToken(user!.id);
    const res = await app.request(
      `/api/agents/stream/?project_id=${project!.id}&token=${token}`,
    );
    assert(res.status === 200 && (res.headers.get("content-type") ?? "").includes("text/event-stream"), "SSE: 200 text/event-stream with token");

    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    let buf = "";
    async function readUntil(pred: (s: string) => boolean, ms = 2000): Promise<string> {
      const deadline = Date.now() + ms;
      while (Date.now() < deadline) {
        if (pred(buf)) return buf;
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
      }
      return buf;
    }

    await readUntil((s) => s.includes("event: CONNECTED"));
    assert(buf.includes("event: CONNECTED"), "SSE: emits CONNECTED frame");

    // Publish onto the project stream and confirm it reaches the wire.
    publishToProject(project!.id, { type: "AI_MESSAGE", _sse_event: "AI_MESSAGE", content: "yo", project_id: project!.id });
    await readUntil((s) => s.includes("event: AI_MESSAGE"));
    assert(buf.includes("event: AI_MESSAGE") && buf.includes('"content":"yo"'), "SSE: relays a published event by _sse_event name");
    await reader.cancel().catch(() => {});

    // Crash recovery now flags this ready+chatted project as paused(server_restart).
    await markCrashedProjectsAsPaused();
    const refreshed = await db.query.projects.findFirst({ where: eq(projects.id, project!.id) });
    assert(!!refreshed?.agent_paused && refreshed.paused_reason === "server_restart", "crash recovery pauses a mid-run project");

    // agent/status endpoint reflects it (cookie auth via access token would be
    // needed; we assert the DB state which the endpoint mirrors 1:1).
  }

  console.log(`\n✅ agents:check passed (${passed} assertions)`);
  process.exit(0);
} catch (err) {
  console.error(`\n❌ agents:check failed after ${passed} assertions`);
  console.error(err);
  process.exit(1);
}

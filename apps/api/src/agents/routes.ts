// Agent HTTP + SSE routes — port of apps/agents/views.py + urls.
//
// Mounted at /api/agents. Endpoints match what the frontend (useAgentSSE +
// ChatStore) already calls, so apps/web / deverse_frontend need no changes:
//   GET  /stream/                              (SSE — token or cookie auth)
//   POST /projects/:id/chat/                   (send_chat_message)
//   POST /resume/                              (HITL clarification answer)
//   POST /projects/:id/stop/                   (stop_agent)
//   GET  /projects/:id/agent/status/           (agent_status)
//   POST /projects/:id/agent/pause/            (pause_agent)
//   POST /projects/:id/agent/resume/           (resume_agent — re-dispatch on restart)
//   GET  /projects/:id/chat-history/           (hydration)

import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { getCookie } from "hono/cookie";
import { and, asc, eq } from "drizzle-orm";
import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { SystemMessage, HumanMessage } from "@langchain/core/messages";
import { getConfiguredModel, getSketchInterpreterSystemPrompt } from "@deverse/agent-core";
import { ChatHistory, AgentStatus } from "@deverse/contracts";

import { getWorkspacePath, isSafePath } from "../files/utils";
import { db } from "../db/client";
import { projects, chatMessages, agentActivities, clarificationRequests } from "../db/schema";
import { users } from "../db/schema";
import { verifyAccess, verifySseToken } from "../auth/jwt";
import { ACCESS_TOKEN_COOKIE } from "../auth/cookies";
import { requireAuth, type AuthVariables } from "../auth/middleware";
import { getOwnedProject, notFound } from "../projects/owner";
import { startAgent, stopAgent } from "./run-manager";
import { subscribeProject, unsubscribeProject, getSession, TIMEOUT } from "./session";

export const agentRoutes = new Hono<{ Variables: AuthVariables }>();

// ── GET /stream/ — Server-Sent Events ─────────────────────────────────────────
// EventSource can't send Authorization headers, so accept a short-lived SSE
// token via ?token=, falling back to the access_token cookie. NOT behind
// requireAuth (which only checks bearer/cookie).
agentRoutes.get("/stream/", async (c) => {
  const cookieToken = getCookie(c, ACCESS_TOKEN_COOKIE);
  const queryToken = c.req.query("token");

  let userId: string | null = null;
  if (cookieToken) {
    try {
      userId = (await verifyAccess(cookieToken)).user_id;
    } catch {
      /* fall through to query token */
    }
  }
  if (!userId && queryToken) {
    try {
      userId = (await verifySseToken(queryToken)).user_id;
    } catch {
      try {
        userId = (await verifyAccess(queryToken)).user_id;
      } catch {
        /* invalid */
      }
    }
  }
  if (!userId) return c.json({ error: "Authentication required." }, 401);

  const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
  if (!user || !user.is_active) return c.json({ error: "Invalid token" }, 401);

  const projectId = c.req.query("project_id") ?? c.req.query("thread_id");
  if (!projectId) return c.json({ error: "project_id required" }, 400);

  // Ownership check — never stream another user's project.
  const project = await db.query.projects.findFirst({
    where: and(eq(projects.id, projectId), eq(projects.user_id, userId)),
  });
  if (!project) return c.json({ error: "Access denied" }, 403);

  const lastEventIdRaw = c.req.query("last_event_id");
  const lastEventId = lastEventIdRaw ? Number(lastEventIdRaw) : undefined;
  const q = subscribeProject(projectId, Number.isFinite(lastEventId) ? lastEventId : undefined);

  return streamSSE(c, async (stream) => {
    stream.onAbort(() => unsubscribeProject(projectId, q));

    await stream.writeSSE({
      event: "CONNECTED",
      data: JSON.stringify({ message: "SSE stream connected" }),
    });

    while (!stream.aborted && !stream.closed) {
      const ev = await q.get(5000);
      if (ev === TIMEOUT) {
        await stream.writeSSE({
          event: "HEARTBEAT",
          data: JSON.stringify({ timestamp: Date.now() / 1000 }),
        });
        continue;
      }
      // _sse_event carries the SSE event name; data.type holds the subtype.
      const name = (ev._sse_event as string) ?? (ev.type as string) ?? "MESSAGE";
      const { _sse_event, ...rest } = ev;
      void _sse_event;
      // Some Phase-7 events nest their payload under `data` (e.g.
      // CANVAS_FRAME_ADDED) — unwrap it like Django's event.get('data', event).
      const inner = rest.data;
      const payload =
        inner && typeof inner === "object" && !Array.isArray(inner)
          ? (inner as Record<string, unknown>)
          : rest;
      const id = ev._id != null ? String(ev._id) : undefined;
      await stream.writeSSE({ event: name, id, data: JSON.stringify(payload) });
    }
    unsubscribeProject(projectId, q);
  });
});

// ── POST /projects/:id/chat/ — send a chat message + trigger the agent ─────────
agentRoutes.post("/projects/:id/chat/", requireAuth, async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);

  // Accept JSON { content } or multipart (content field). Image attachments are
  // not yet persisted in the OSS build (noted) — text content drives the run.
  let content = "";
  const ctype = c.req.header("content-type") ?? "";
  if (ctype.includes("application/json")) {
    const body = (await c.req.json().catch(() => ({}))) as { content?: string };
    content = (body.content ?? "").trim();
  } else {
    const body = await c.req.parseBody().catch(() => ({}) as Record<string, unknown>);
    content = String(body.content ?? "").trim();
  }
  if (!content) return c.json({ error: "Content required" }, 400);

  if (project.status !== "ready") {
    return c.json({ error: `Project is not ready. Current status: ${project.status}` }, 400);
  }

  // Paused handling: auto-resume after a manual stop; otherwise require resume.
  if (project.agent_paused) {
    if (project.paused_reason === "user_manual") {
      await db
        .update(projects)
        .set({ agent_paused: false, paused_reason: "" })
        .where(eq(projects.id, project.id));
    } else {
      return c.json(
        {
          error: "Agent work is paused for this project",
          paused_reason: project.paused_reason || "unknown",
          action_required: "resume",
          message: 'Click "Resume Work" to continue agent execution',
        },
        423,
      );
    }
  }

  // Idempotency: one live run per project.
  const existing = getSession(project.id);
  if (existing && existing.running) {
    return c.json({ error: "Agent already running on this project" }, 409);
  }

  const [message] = await db
    .insert(chatMessages)
    .values({ project_id: project.id, sender: "user", content })
    .returning();

  startAgent({
    projectId: project.id,
    message: content,
    userId: c.get("user").id,
    mode: "chat",
  });

  return c.json({ message, status: "processing", thread_id: project.id }, 201);
});

// ── POST /resume/ — answer a clarification (HITL) ─────────────────────────────
agentRoutes.post("/resume/", requireAuth, async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    thread_id?: string;
    project_id?: string;
    answer?: string;
  };
  const { thread_id, project_id, answer } = body;
  if (!thread_id || !project_id || !answer) {
    return c.json({ error: "thread_id, project_id, and answer are required" }, 400);
  }

  const project = await getOwnedProject(c, project_id);
  if (!project) return notFound(c);

  // Clear pause so the resumed run can proceed.
  await db
    .update(projects)
    .set({ agent_paused: false, paused_reason: "" })
    .where(eq(projects.id, project.id));

  const runId = startAgent({
    projectId: project.id,
    message: "",
    userId: c.get("user").id,
    mode: "resume",
    resumeAnswer: answer,
    threadId: thread_id,
  });

  return c.json({ status: "processing", message: "Agent resumed", thread_id, run_id: runId });
});

// ── POST /projects/:id/stop/ — stop a running agent ───────────────────────────
agentRoutes.post("/projects/:id/stop/", requireAuth, async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  const wasRunning = await stopAgent(project.id);
  return c.json({ status: "stopped", was_running: wasRunning });
});

// ── GET /projects/:id/agent/status/ ───────────────────────────────────────────
agentRoutes.get("/projects/:id/agent/status/", requireAuth, async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  return c.json(
    AgentStatus.parse({
      project_id: project.id,
      paused: project.agent_paused,
      paused_reason: project.paused_reason || null,
      status: project.agent_paused ? "paused" : "active",
    }),
  );
});

// ── POST /projects/:id/agent/pause/ ───────────────────────────────────────────
agentRoutes.post("/projects/:id/agent/pause/", requireAuth, async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  const body = (await c.req.json().catch(() => ({}))) as { reason?: string };
  const valid = ["user_left", "user_manual", "credits_exhausted", "error", "server_restart"];
  const reason = valid.includes(body.reason ?? "") ? body.reason! : "user_manual";

  await db
    .update(projects)
    .set({ agent_paused: true, paused_reason: reason })
    .where(eq(projects.id, project.id));
  return c.json({ status: "paused", reason, message: "Agent work has been paused" });
});

// ── POST /projects/:id/agent/resume/ — unpause + re-dispatch after restart ─────
agentRoutes.post("/projects/:id/agent/resume/", requireAuth, async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  if (!project.agent_paused) return c.json({ error: "Agent is not paused" }, 400);

  const previousReason = project.paused_reason;
  await db
    .update(projects)
    .set({ agent_paused: false, paused_reason: "" })
    .where(eq(projects.id, project.id));

  // After a server restart the run must be re-dispatched: a fresh task loads the
  // LangGraph checkpoint and continues where it left off.
  let runId: string | null = null;
  if (previousReason === "server_restart") {
    runId = startAgent({
      projectId: project.id,
      message: "",
      userId: c.get("user").id,
      mode: "resume",
      threadId: project.id,
    });
  }

  return c.json({
    status: "resumed",
    previous_reason: previousReason,
    message: "Agent work has been resumed.",
    run_id: runId,
  });
});

// ── GET /projects/:id/chat-history/ — hydration on page load ───────────────────
agentRoutes.get("/projects/:id/chat-history/", requireAuth, async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);

  const [activities, messages, clarifications] = await Promise.all([
    db
      .select()
      .from(agentActivities)
      .where(eq(agentActivities.project_id, project.id))
      .orderBy(asc(agentActivities.created_at)),
    db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.project_id, project.id))
      .orderBy(asc(chatMessages.created_at)),
    db
      .select()
      .from(clarificationRequests)
      .where(eq(clarificationRequests.project_id, project.id))
      .orderBy(asc(clarificationRequests.created_at)),
  ]);

  return c.json(
    ChatHistory.parse({
      // Alias activity_type → tool + created_at → timestamp for the timeline UI.
      activities: activities.map((a) => ({ ...a, tool: a.activity_type, timestamp: a.created_at })),
      messages,
      clarifications,
      // Billing is stubbed in OSS — no aggregated token ledger yet.
      token_usage: { total_input: 0, total_output: 0, total_cache_read: 0, total_reasoning: 0 },
    }),
  );
});

// ── POST /projects/:id/interpret-sketch/ — vision: sketch → build prompt ───────
// Port of interpret_sketch (agents/views.py). Multipart: file (PNG) + optional
// context. Saves the sketch under the workspace ref dir, runs a vision LLM with
// the agent-core sketch-interpreter prompt, returns { prompt, sketch_url }.
agentRoutes.post("/projects/:id/interpret-sketch/", requireAuth, async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);

  const body = await c.req.parseBody().catch(() => ({}) as Record<string, unknown>);
  const file = body.file;
  if (!(file instanceof File)) {
    return c.json({ error: 'No file provided. Send sketch as "file" field.' }, 400);
  }
  if (file.size > 10 * 1024 * 1024) return c.json({ error: "File too large. Max 10MB." }, 400);
  const context = typeof body.context === "string" ? body.context : "";

  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = file.type || "image/png";
  const b64 = bytes.toString("base64");

  // Persist the sketch so the generated app can reference it at /images/ref/.
  const refDir = path.join(getWorkspacePath(project.id), "frontend", "public", "images", "ref");
  const filename = `sketch_${randomUUID().slice(0, 8)}.png`;
  const dest = path.join(refDir, filename);
  if (isSafePath(getWorkspacePath(project.id), dest)) {
    await mkdir(refDir, { recursive: true });
    await writeFile(dest, bytes);
  }

  try {
    const model = await getConfiguredModel("planner");
    const messages = [
      new SystemMessage(getSketchInterpreterSystemPrompt(context)),
      new HumanMessage({
        content: [
          { type: "text", text: "Analyze this sketch/wireframe and generate a structured prompt describing the UI layout:" },
          { type: "image_url", image_url: { url: `data:${mime};base64,${b64}` } },
        ] as never,
      }),
    ];
    const response = await model.invoke(messages);
    const prompt =
      typeof response.content === "string" ? response.content : String(response.content);
    return c.json({ prompt, sketch_url: `/images/ref/${filename}` });
  } catch (err) {
    return c.json(
      { error: `Failed to interpret sketch: ${err instanceof Error ? err.message : String(err)}` },
      500,
    );
  }
});

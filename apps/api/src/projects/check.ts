import { eq } from "drizzle-orm";
import { app } from "../index";
import { websocket } from "../files/ws";
import { db, sqlite } from "../db/client";
import { users, emailVerificationTokens } from "../db/schema";

// End-to-end smoke test for the Phase 4 product API: projects CRUD, editor
// config/frames, sketch, assets, version-control, github, and the file
// WebSocket. Drives the real handlers (app.request) + a live WS round-trip.

let passed = 0;
function assert(cond: boolean, label: string) {
  if (!cond) throw new Error(`FAILED: ${label}`);
  passed++;
  console.log(`✓ ${label}`);
}

const jar = new Map<string, string>();
function absorb(res: Response) {
  for (const sc of res.headers.getSetCookie()) {
    const [pair] = sc.split(";");
    const i = pair!.indexOf("=");
    jar.set(pair!.slice(0, i), pair!.slice(i + 1));
  }
}
function req(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (jar.size) headers.set("Cookie", [...jar].map(([k, v]) => `${k}=${v}`).join("; "));
  if (init.body) headers.set("Content-Type", "application/json");
  return app.request(path, { ...init, headers });
}

const email = `proj-check-${Date.now()}@deverse.local`;
const password = "Sup3rSecret";
let accessToken = "";
let projectId = "";

try {
  // --- auth: register → verify → login ---
  await req("/api/auth/register/", {
    method: "POST",
    body: JSON.stringify({ email, password, full_name: "Proj Check" }),
  });
  const user = (await db.query.users.findFirst({ where: eq(users.email, email) }))!;
  const tok = (await db.query.emailVerificationTokens.findFirst({
    where: eq(emailVerificationTokens.user_id, user.id),
  }))!;
  await req("/api/auth/verify-email/", {
    method: "POST",
    body: JSON.stringify({ token: tok.token }),
  });
  let res = await req("/api/auth/login/", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  absorb(res);
  accessToken = ((await res.json()) as { access: string }).access;
  assert(jar.has("access_token"), "auth: logged in");

  // --- projects ---
  res = await req("/api/projects/", {
    method: "POST",
    body: JSON.stringify({
      name: "Check Project",
      description: "made by check",
      project_type: "full_stack_app",
    }),
  });
  let json = (await res.json()) as any;
  projectId = json.id;
  assert(res.status === 201 && json.status === "pending" && !!projectId, "projects: create → 201");

  res = await req("/api/projects/");
  json = await res.json();
  assert(res.status === 200 && json.length === 1, "projects: list");

  res = await req(`/api/projects/${projectId}/`);
  json = await res.json();
  assert(
    res.status === 200 && json.frontend_port >= 3100 && json.backend_port >= 8100,
    "projects: retrieve has allocated ports",
  );

  res = await req(`/api/projects/${projectId}/status/`);
  assert(res.status === 200, "projects: status");

  // --- editor config + frames ---
  res = await req(`/api/projects/${projectId}/editor-config/`);
  json = await res.json();
  assert(
    res.status === 200 && json.frames.length === 1 && json.frames[0].name === "Desktop",
    "editor: auto-created config + Desktop frame",
  );

  res = await req(`/api/projects/${projectId}/editor-config/`, {
    method: "PATCH",
    body: JSON.stringify({ zoom: 1.5, last_open_file: "src/app/page.tsx" }),
  });
  json = await res.json();
  assert(res.status === 200 && json.zoom === 1.5, "editor: patch config");

  res = await req(`/api/projects/${projectId}/editor-config/frames/`, {
    method: "POST",
    body: JSON.stringify({ name: "Mobile", width: 390, height: 844 }),
  });
  json = await res.json();
  const frameId = json.id;
  assert(res.status === 201 && json.order === 1, "editor: create frame (order defaulted)");

  res = await req(`/api/projects/${projectId}/editor-config/frames/bulk_update/`, {
    method: "POST",
    body: JSON.stringify({ frames: [{ id: frameId, x: 100, y: 200 }] }),
  });
  json = await res.json();
  assert(res.status === 200 && json.frames[0].x === 100, "editor: bulk_update frame");

  res = await req(`/api/projects/${projectId}/editor-config/frames/${frameId}/`, {
    method: "DELETE",
  });
  assert(res.status === 204, "editor: delete frame");

  // --- sketch ---
  res = await req(`/api/projects/${projectId}/sketch/`, {
    method: "PUT",
    body: JSON.stringify({ strokes: [{ type: "pen", points: [1, 2] }] }),
  });
  json = await res.json();
  assert(res.status === 200 && json.strokes.length === 1, "sketch: save");
  res = await req(`/api/projects/${projectId}/sketch/`);
  json = await res.json();
  assert(json.strokes.length === 1, "sketch: read back");

  // --- assets (no workspace yet → empty) ---
  res = await req(`/api/projects/${projectId}/assets/`);
  json = await res.json();
  assert(res.status === 200 && Array.isArray(json) && json.length === 0, "assets: empty list");

  // --- canvas images (db) ---
  res = await req(`/api/projects/${projectId}/canvas-images/`);
  json = await res.json();
  assert(res.status === 200 && json.length === 0, "canvas-images: empty list");

  // --- version control (no git repos yet) ---
  res = await req(`/api/projects/${projectId}/version-control/`);
  json = await res.json();
  assert(
    res.status === 200 &&
      json.project_type === "full_stack_app" &&
      json.repos.backend.exists === false &&
      json.repos.frontend.exists === false,
    "version-control: repos report exists:false",
  );

  // --- github connection (not connected) ---
  res = await req("/api/github/connection/");
  json = await res.json();
  assert(res.status === 404 && json.connected === false, "github: connection 404 {connected:false}");

  // --- file WebSocket round-trip (live server) ---
  const server = Bun.serve({ port: 0, fetch: app.fetch, websocket });
  try {
    await wsRoundTrip(`ws://localhost:${server.port}/ws/files/${projectId}/`, accessToken);
    assert(true, "ws: write → read → list round-trip");
  } finally {
    server.stop(true);
  }

  // --- delete project ---
  res = await req(`/api/projects/${projectId}/`, { method: "DELETE" });
  json = await res.json();
  assert(res.status === 200 && /deleted successfully/.test(json.message), "projects: delete");

  console.log(`\n✓ all ${passed} project-api checks passed`);
} finally {
  await db.delete(users).where(eq(users.email, email));
  sqlite.close();
}

// Exercises the file WS protocol: write a file, read it back, list the tree.
async function wsRoundTrip(url: string, token: string): Promise<void> {
  const ws = new WebSocket(url, ["access_token", token]);
  const pending = new Map<string, (msg: any) => void>();

  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(String(ev.data));
    const cb = pending.get(msg.request_id);
    if (cb) {
      pending.delete(msg.request_id);
      cb(msg);
    }
  });

  await new Promise<void>((resolve, reject) => {
    ws.addEventListener("open", () => resolve());
    ws.addEventListener("error", () => reject(new Error("ws error")));
    setTimeout(() => reject(new Error("ws open timeout")), 3000);
  });

  const call = (type: string, data: unknown) =>
    new Promise<any>((resolve) => {
      const request_id = crypto.randomUUID();
      pending.set(request_id, resolve);
      ws.send(JSON.stringify({ type, request_id, data }));
    });

  const write = await call("write_file", { path: "hello.txt", content: "hi there" });
  if (!write.success) throw new Error("ws write_file failed");
  const read = await call("read_file", { path: "hello.txt" });
  if (!read.success || read.data.content !== "hi there")
    throw new Error("ws read_file mismatch");
  const list = await call("list_files", { path: "/" });
  if (!list.success || !list.data.children.some((ch: any) => ch.name === "hello.txt"))
    throw new Error("ws list_files missing file");

  ws.close();
}

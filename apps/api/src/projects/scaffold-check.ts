import { eq } from "drizzle-orm";
import { createSandbox } from "@deverse/sandbox";
import { readManifest } from "@deverse/sandbox";
import { db, sqlite } from "../db/client";
import { users, projects, editorFrames } from "../db/schema";
import { getOrCreateEditorConfig } from "./editor";
import { scaffoldArtifactForProject } from "./scaffold";
import { env } from "../config/env";

// End-to-end Phase 5 check (the done-when): create a workspace, scaffold a
// webapp artifact, confirm it serves on localhost, deverse.json + a canvas frame
// are created. Real network: clones templates + bun install (can take ~1 min).

const sandbox = createSandbox(env.SANDBOX_DRIVER);
let passed = 0;
const ok = (c: boolean, l: string) => {
  if (!c) throw new Error(`FAILED: ${l}`);
  passed++;
  console.log(`✓ ${l}`);
};

const email = `scaffold-${Date.now()}@deverse.local`;
let projectId = "";

try {
  // Seed a bun_monorepo project directly.
  const [user] = await db
    .insert(users)
    .values({ email, full_name: "Scaffold Check", password: "!x" })
    .returning();
  const [project] = await db
    .insert(projects)
    .values({
      user_id: user!.id,
      name: "Scaffold Check",
      description: "phase 5 verify",
      project_type: "frontend_only",
      stack_type: "bun_monorepo",
      frontend_port: 3100,
    })
    .returning();
  projectId = project!.id;
  await getOrCreateEditorConfig(projectId); // default Desktop frame (as in real flow)

  console.log("→ createWorkspace (clone base + install + start router)…");
  const ws = await sandbox.createWorkspace(projectId);
  ok(!!ws.path, "createWorkspace returned a path");
  const m1 = await readManifest(ws.path);
  ok(typeof m1.routerPort === "number", `router started on port ${m1.routerPort}`);

  console.log("→ scaffoldArtifact webapp 'main-app' (clone template + install + start vite)…");
  const result = await scaffoldArtifactForProject(projectId, "webapp", "main-app");
  ok(result.id === "main-app" && result.basePath === "/artifacts/main-app/", "scaffold returned id + basePath");
  ok(result.port >= 5173, `artifact allocated Vite port ${result.port}`);

  // deverse.json registered the artifact.
  const m2 = await readManifest(ws.path);
  ok(
    m2.artifacts.some((a) => a.id === "main-app" && a.localPort === result.port),
    "deverse.json registered the artifact",
  );

  // The artifact serves on localhost:<port>/artifacts/main-app/.
  const res = await fetch(`http://localhost:${result.port}/artifacts/main-app/`, {
    redirect: "manual",
    signal: AbortSignal.timeout(5000),
  });
  ok(res.status >= 200 && res.status < 400, `artifact serves on localhost:${result.port} (HTTP ${res.status})`);

  // The router proxies it too.
  const preview = await sandbox.getPreviewUrl(projectId);
  const routed = await fetch(`${preview.replace(/\/$/, "")}/artifacts/main-app/`, {
    redirect: "manual",
    signal: AbortSignal.timeout(5000),
  }).then((r) => r.status).catch(() => 0);
  ok(routed >= 200 && routed < 400, `router proxies the artifact (${preview} → HTTP ${routed})`);

  // A canvas frame was created and linked to the artifact.
  const config = await getOrCreateEditorConfig(projectId);
  const frames = await db
    .select()
    .from(editorFrames)
    .where(eq(editorFrames.editor_config_id, config.id));
  const artifactFrame = frames.find((f) => f.artifact_id === "main-app");
  ok(!!artifactFrame, "canvas frame created for the artifact");
  ok(
    !!artifactFrame?.artifact_url && artifactFrame.artifact_url.includes("/artifacts/main-app/"),
    `frame linked to artifact_url (${artifactFrame?.artifact_url})`,
  );

  console.log(`\n✓ all ${passed} scaffold checks passed`);
} finally {
  if (projectId) {
    console.log("→ teardown (kill processes + remove workspace)…");
    await sandbox.teardown(projectId);
  }
  await db.delete(users).where(eq(users.email, email));
  sqlite.close();
}

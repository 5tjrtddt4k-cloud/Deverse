import { rm, readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import type { ArtifactType } from "@deverse/contracts";
import type { ExecResult, Sandbox, ScaffoldResult } from "./types";
import {
  workspacePath,
  WORKSPACE_BASE_REPO,
  ARTIFACT_TEMPLATE_REPOS,
  ROUTER_PORT_START,
  NAME_RE,
  PLACEHOLDER_FILES,
  VITE_TYPES,
} from "./config";
import {
  readManifest,
  writeManifest,
  allocatePort,
  portStartFor,
  run,
  spawnDetached,
  pollHealth,
  killTree,
  type ArtifactEntry,
} from "./workspace";

// Replace %%NAME%%/%%PORT%%/%%BASE_PATH%% in the known template files.
async function replacePlaceholders(
  dir: string,
  subs: Record<string, string>,
): Promise<void> {
  for (const rel of PLACEHOLDER_FILES) {
    const fp = path.join(dir, rel);
    if (!existsSync(fp)) continue;
    let text = await readFile(fp, "utf-8");
    let changed = false;
    for (const [k, v] of Object.entries(subs)) {
      if (text.includes(k)) {
        text = text.split(k).join(v);
        changed = true;
      }
    }
    if (changed) await writeFile(fp, text);
  }
}

// Patch the workspace router's hard-coded `port: 3000` to an allocated host
// port (containers gave every router its own 3000; on a shared host we can't).
async function patchRouterPort(dir: string, port: number): Promise<void> {
  const routerFile = path.join(dir, "router.ts");
  if (!existsSync(routerFile)) return;
  const text = await readFile(routerFile, "utf-8");
  await writeFile(routerFile, text.replace(/port:\s*3000/, `port: ${port}`));
}

/**
 * OSS default driver. Runs the generated bun-monorepo workspace as a host
 * process tree under DEVERSE_WORKSPACE_DIR — no containers, SQLite, localhost
 * ports. Faithful port of services/workspace + tools/workspace_tools.py
 * (feat/bun-monorepo) minus Podman/Traefik/EFS.
 */
export class SubprocessSandbox implements Sandbox {
  /** Clone the workspace base, install, and start the router. Idempotent. */
  async createWorkspace(projectId: string): Promise<{ path: string }> {
    const dir = workspacePath(projectId);
    if (existsSync(path.join(dir, "package.json"))) {
      return { path: dir };
    }

    await mkdir(path.dirname(dir), { recursive: true });

    const clone = await run(
      ["git", "clone", "--depth=1", WORKSPACE_BASE_REPO, dir],
      path.dirname(dir),
    );
    if (clone.code !== 0) {
      throw new Error(`Failed to clone workspace base: ${clone.stderr}`);
    }
    await rm(path.join(dir, ".git"), { recursive: true, force: true });

    // Non-fatal: a failed install still lets the agent inspect/fix the workspace.
    await run(["bun", "install"], dir);

    const routerPort = await allocatePort(ROUTER_PORT_START);
    await patchRouterPort(dir, routerPort);
    const routerPid = await spawnDetached(
      ["bun", "run", "router.ts"],
      dir,
      "router.log",
    );

    const manifest = await readManifest(dir);
    manifest.routerPort = routerPort;
    manifest.routerPid = routerPid;
    await writeManifest(dir, manifest);

    return { path: dir };
  }

  /** Clone a template, wire placeholders, install, start its dev server, register it. */
  async scaffoldArtifact(
    projectId: string,
    type: ArtifactType,
    name: string,
  ): Promise<ScaffoldResult> {
    const dir = workspacePath(projectId);
    if (!existsSync(path.join(dir, "package.json"))) {
      throw new Error(
        "Workspace not created — call createWorkspace before scaffoldArtifact.",
      );
    }

    name = name.trim().toLowerCase();
    const templateRepo = ARTIFACT_TEMPLATE_REPOS[type];
    if (!templateRepo) {
      throw new Error(
        `Unknown artifact_type '${type}'. Choose from: ${Object.keys(ARTIFACT_TEMPLATE_REPOS).join(", ")}`,
      );
    }
    if (!NAME_RE.test(name)) {
      throw new Error(
        `Invalid artifact name '${name}'. Use lowercase letters, digits, and hyphens; must start with a letter.`,
      );
    }

    const manifest = await readManifest(dir);
    if (manifest.artifacts.some((a) => a.id === name)) {
      throw new Error(`Artifact '${name}' already exists in deverse.json.`);
    }

    const port = await allocatePort(
      portStartFor(type),
      new Set(manifest.artifacts.map((a) => a.localPort)),
    );
    const basePath = `/artifacts/${name}/`;
    const artifactDir = path.join(dir, "artifacts", name);

    // Clone template (clean any stale dir first).
    if (existsSync(artifactDir)) {
      await rm(artifactDir, { recursive: true, force: true });
    }
    await mkdir(path.join(dir, "artifacts"), { recursive: true });
    const clone = await run(
      ["git", "clone", "--depth=1", templateRepo, artifactDir],
      dir,
    );
    if (clone.code !== 0) {
      throw new Error(`Failed to clone template ${templateRepo}: ${clone.stderr}`);
    }
    await rm(path.join(artifactDir, ".git"), { recursive: true, force: true });

    await replacePlaceholders(artifactDir, {
      "%%NAME%%": name,
      "%%PORT%%": String(port),
      "%%BASE_PATH%%": basePath,
    });

    // Non-fatal (pre-warmed cache rarely fails badly; agent can recover).
    await run(["bun", "install"], artifactDir);

    let publicDir: string | null = null;
    try {
      const meta = JSON.parse(
        await readFile(path.join(artifactDir, "deverse.artifact.json"), "utf-8"),
      );
      publicDir = meta.publicDir ?? null;
    } catch {
      /* template without artifact meta */
    }

    // All artifact dev scripts are named "dev" (the command varies by type).
    const startCmd = "bun run dev";
    const pid = await spawnDetached(["bun", "run", "dev"], artifactDir, `${name}.log`);

    // Best-effort: wait for Vite to compile so the first request isn't blank.
    await pollHealth(`http://localhost:${port}${basePath}`);

    const entry: ArtifactEntry = {
      id: name,
      type,
      path: basePath,
      localPort: port,
      startCmd,
      entryDir: `artifacts/${name}`,
      publicDir,
      pid,
    };
    manifest.artifacts.push(entry);
    await writeManifest(dir, manifest);

    return { id: name, type, port, basePath };
  }

  async exec(projectId: string, cmd: string[]): Promise<ExecResult> {
    const dir = workspacePath(projectId);
    const r = await run(cmd, dir);
    return { code: r.code, stdout: r.stdout, stderr: r.stderr };
  }

  async getPreviewUrl(projectId: string): Promise<string> {
    const dir = workspacePath(projectId);
    const m = await readManifest(dir);
    if (m.routerPort) return `http://localhost:${m.routerPort}/`;
    const visual = m.artifacts.find((a) => VITE_TYPES.has(a.type));
    if (visual) return `http://localhost:${visual.localPort}${visual.path}`;
    throw new Error("No preview available — workspace has no running server.");
  }

  async teardown(projectId: string): Promise<void> {
    const dir = workspacePath(projectId);
    if (!existsSync(dir)) return;
    const m = await readManifest(dir);
    for (const a of m.artifacts) if (a.pid) await killTree(a.pid);
    if (m.routerPid) await killTree(m.routerPid);
    await rm(dir, { recursive: true, force: true });
  }

  async restartArtifact(
    projectId: string,
    type?: ArtifactType,
  ): Promise<{ restarted: number }> {
    const dir = workspacePath(projectId);
    if (!existsSync(path.join(dir, "package.json"))) return { restarted: 0 };
    const m = await readManifest(dir);
    const targets = m.artifacts.filter((a) =>
      type ? a.type === type : VITE_TYPES.has(a.type),
    );
    let restarted = 0;
    for (const a of targets) {
      if (a.pid) await killTree(a.pid);
      const artifactDir = path.join(dir, a.entryDir ?? path.join("artifacts", a.id));
      a.pid = await spawnDetached(["bun", "run", "dev"], artifactDir, `${a.id}.log`);
      restarted++;
    }
    if (restarted) await writeManifest(dir, m);
    return { restarted };
  }

  async logFilePath(
    projectId: string,
    target: "backend" | "frontend",
  ): Promise<string | null> {
    const dir = workspacePath(projectId);
    if (!existsSync(dir)) return null;
    const m = await readManifest(dir);
    const pick =
      target === "backend"
        ? m.artifacts.find((a) => a.type === "api")
        : m.artifacts.find((a) => VITE_TYPES.has(a.type));
    if (pick) {
      const p = path.join(
        dir,
        pick.entryDir ?? path.join("artifacts", pick.id),
        ".deverse",
        `${pick.id}.log`,
      );
      if (existsSync(p)) return p;
    }
    const router = path.join(dir, ".deverse", "router.log");
    return existsSync(router) ? router : null;
  }
}

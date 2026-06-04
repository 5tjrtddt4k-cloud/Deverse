import { createServer } from "node:net";
import { existsSync, readdirSync, openSync, readFileSync } from "node:fs";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import type { ArtifactType } from "@deverse/contracts";
import {
  WORKSPACE_DIR,
  VITE_TYPES,
  VITE_PORT_START,
  API_PORT_START,
} from "./config";

// deverse.json — the workspace manifest the router reads. Mirrors the shape
// written by workspace_tools.py, plus host-only `pid`/`routerPort`/`routerPid`
// (no container to track processes for us).
export interface ArtifactEntry {
  id: string;
  type: ArtifactType;
  path: string;
  localPort: number;
  startCmd: string;
  entryDir: string;
  publicDir: string | null;
  pid?: number;
}

export interface DeverseManifest {
  version: string;
  artifacts: ArtifactEntry[];
  routerPort?: number;
  routerPid?: number;
}

function manifestPath(workspaceDir: string): string {
  return path.join(workspaceDir, "deverse.json");
}

export async function readManifest(workspaceDir: string): Promise<DeverseManifest> {
  const p = manifestPath(workspaceDir);
  if (existsSync(p)) {
    try {
      return JSON.parse(await readFile(p, "utf-8"));
    } catch {
      /* fall through to default */
    }
  }
  return { version: "1", artifacts: [] };
}

export async function writeManifest(
  workspaceDir: string,
  data: DeverseManifest,
): Promise<void> {
  await writeFile(manifestPath(workspaceDir), JSON.stringify(data, null, 2));
}

/** True if nothing is currently bound to the port on localhost. */
export function isPortFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const srv = createServer();
    srv.once("error", () => resolve(false));
    srv.once("listening", () => srv.close(() => resolve(true)));
    srv.listen(port, "127.0.0.1");
  });
}

// Every port already claimed by any workspace on this host (deverse.json scan).
function hostUsedPorts(): Set<number> {
  const used = new Set<number>();
  if (!existsSync(WORKSPACE_DIR)) return used;
  for (const entry of readdirSync(WORKSPACE_DIR)) {
    if (!entry.startsWith("project-")) continue;
    const p = path.join(WORKSPACE_DIR, entry, "deverse.json");
    if (!existsSync(p)) continue;
    try {
      const m: DeverseManifest = JSON.parse(readFileSync(p, "utf-8"));
      if (m.routerPort) used.add(m.routerPort);
      for (const a of m.artifacts ?? []) if (a.localPort) used.add(a.localPort);
    } catch {
      /* ignore unreadable manifest */
    }
  }
  return used;
}

/**
 * Allocate a free host port for an artifact type (or router). Unlike the
 * container model (per-container ports never collide), host ports are shared,
 * so we skip both manifest-claimed and actively-bound ports.
 */
export async function allocatePort(
  start: number,
  extraUsed: Set<number> = new Set(),
): Promise<number> {
  const used = hostUsedPorts();
  for (const e of extraUsed) used.add(e);
  let port = start;
  // up to 2000 candidates — generous headroom over the ranges
  for (let i = 0; i < 2000; i++, port++) {
    if (used.has(port)) continue;
    if (await isPortFree(port)) return port;
  }
  throw new Error(`No free port available from ${start}`);
}

export function portStartFor(type: ArtifactType): number {
  return VITE_TYPES.has(type) ? VITE_PORT_START : API_PORT_START;
}

export interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

/** Run a command to completion (git clone, bun install, ...). */
export async function run(
  cmd: string[],
  cwd: string,
  timeoutMs = 180_000,
): Promise<RunResult> {
  try {
    const proc = Bun.spawn(cmd, {
      cwd,
      stdout: "pipe",
      stderr: "pipe",
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const [stdout, stderr] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
    ]);
    const code = await proc.exited;
    return { code, stdout: stdout.trim(), stderr: stderr.trim() };
  } catch (e) {
    return { code: -1, stdout: "", stderr: String(e) };
  }
}

/**
 * Start a long-lived dev server detached from the parent. Its own session
 * (setsid) makes the whole process tree killable as a group on teardown.
 * stdout/stderr go to a log file under .deverse/.
 */
export async function spawnDetached(
  cmd: string[],
  cwd: string,
  logName: string,
): Promise<number> {
  const logDir = path.join(cwd, ".deverse");
  await mkdir(logDir, { recursive: true });
  const fd = openSync(path.join(logDir, logName), "a");
  const proc = Bun.spawn(["setsid", ...cmd], {
    cwd,
    stdout: fd,
    stderr: fd,
    stdin: "ignore",
    env: { ...process.env },
  });
  proc.unref();
  return proc.pid;
}

/** Poll a URL until it returns 2xx/3xx (Vite needs a few seconds to compile). */
export async function pollHealth(
  url: string,
  attempts = 15,
  intervalMs = 1000,
): Promise<boolean> {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(4000) });
      if (res.status >= 200 && res.status < 400) return true;
    } catch {
      /* not up yet */
    }
    await Bun.sleep(intervalMs);
  }
  return false;
}

/** Kill a process and its children (best-effort). */
export async function killTree(pid: number): Promise<void> {
  try {
    // setsid made pid the session/group leader → negative pid kills the group.
    process.kill(-pid, "SIGTERM");
  } catch {
    try {
      process.kill(pid, "SIGTERM");
    } catch {
      /* already dead */
    }
  }
}

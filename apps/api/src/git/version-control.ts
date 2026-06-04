import { existsSync } from "node:fs";
import path from "node:path";

// Port of services/git/version_control.py (read paths + push). All methods are
// non-fatal: failures resolve to empty/false, never throw.

export interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

export interface Commit {
  hash: string;
  message: string;
  date: string;
  author: string;
  files_changed_count: number;
}

export interface ChangedFile {
  status: string;
  path: string;
}

export async function runGit(
  args: string[],
  cwd: string,
  timeoutMs = 30_000,
  extraEnv: Record<string, string> = {},
): Promise<RunResult> {
  try {
    const proc = Bun.spawn(["git", ...args], {
      cwd,
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0", ...extraEnv },
      stdout: "pipe",
      stderr: "pipe",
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

function hasGit(repoPath: string): boolean {
  return existsSync(path.join(repoPath, ".git"));
}

/** Recent commits (single `git log --shortstat` call, parsed by RS \x1e). */
export async function getCommits(repoPath: string, limit = 50): Promise<Commit[]> {
  if (!hasGit(repoPath)) return [];
  const { code, stdout } = await runGit(
    ["log", `-n${limit}`, "--format=%x1e%H||%s||%aI||%an", "--shortstat"],
    repoPath,
  );
  if (code !== 0 || !stdout.trim()) return [];

  const commits: Commit[] = [];
  for (const raw of stdout.split("\x1e")) {
    const chunk = raw.trim();
    if (!chunk) continue;
    const nl = chunk.indexOf("\n");
    const header = (nl === -1 ? chunk : chunk.slice(0, nl)).trim();
    const parts = header.split("||");
    if (parts.length !== 4) continue;

    let fileCount = 0;
    if (nl !== -1) {
      const statLine = chunk.slice(nl + 1).trim();
      const first = statLine.split(/\s+/)[0];
      if (first && /^\d+$/.test(first)) fileCount = parseInt(first, 10);
    }
    commits.push({
      hash: parts[0]!,
      message: parts[1]!,
      date: parts[2]!,
      author: parts[3]!,
      files_changed_count: fileCount,
    });
  }
  return commits;
}

/** Files changed in a commit (status + path). */
export async function getCommitFiles(
  repoPath: string,
  commitHash: string,
): Promise<ChangedFile[]> {
  const { code, stdout } = await runGit(
    ["diff-tree", "--no-commit-id", "--name-status", "-r", commitHash],
    repoPath,
  );
  if (code !== 0 || !stdout.trim()) return [];
  const files: ChangedFile[] = [];
  for (const line of stdout.trim().split("\n")) {
    const tab = line.indexOf("\t");
    if (tab === -1) continue;
    files.push({ status: line.slice(0, tab), path: line.slice(tab + 1) });
  }
  return files;
}

/** Uncommitted changes via `git status --porcelain`. */
export async function getUncommittedFiles(repoPath: string): Promise<ChangedFile[]> {
  if (!hasGit(repoPath)) return [];
  const { code, stdout } = await runGit(["status", "--porcelain"], repoPath);
  if (code !== 0 || !stdout.trim()) return [];
  const files: ChangedFile[] = [];
  for (const line of stdout.trim().split("\n")) {
    if (line.length >= 4) {
      files.push({ status: line.slice(0, 2).trim(), path: line.slice(3) });
    }
  }
  return files;
}

/** Commit hashes ahead of origin/main. */
export async function getUnpushedHashes(repoPath: string): Promise<Set<string>> {
  if (!hasGit(repoPath)) return new Set();
  const { code, stdout } = await runGit(
    ["log", "origin/main..HEAD", "--format=%H"],
    repoPath,
  );
  if (code !== 0 || !stdout.trim()) return new Set();
  return new Set(stdout.trim().split("\n"));
}

/** Current branch name (defaults to "main"). */
export async function getCurrentBranch(repoPath: string): Promise<string> {
  const { code, stdout } = await runGit(
    ["rev-parse", "--abbrev-ref", "HEAD"],
    repoPath,
  );
  return code === 0 && stdout ? stdout : "main";
}

/** Set local git identity (used before pushes). */
export async function configureIdentity(
  repoPath: string,
  userName: string,
  userEmail: string,
): Promise<boolean> {
  const name = userName || "Deverse User";
  const email = userEmail || "user@deverse.app";
  const r1 = await runGit(["config", "user.name", name], repoPath);
  const r2 = await runGit(["config", "user.email", email], repoPath);
  return r1.code === 0 && r2.code === 0;
}

/** Push HEAD to origin/<branch>. */
export async function autoPush(
  repoPath: string,
  remote = "origin",
  branch = "main",
): Promise<boolean> {
  if (!hasGit(repoPath)) return false;
  const { code } = await runGit(["push", remote, branch], repoPath, 60_000);
  return code === 0;
}

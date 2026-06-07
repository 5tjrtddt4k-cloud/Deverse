import { Hono } from "hono";
import path from "node:path";
import { requireAuth, type AuthVariables } from "../auth/middleware";
import { getOwnedProject, notFound, type ProjectRow } from "./owner";
import { getWorkspacePath } from "../files/utils";
import {
  getCommits,
  getCommitFiles,
  getUncommittedFiles,
  getUnpushedHashes,
  getCurrentBranch,
  autoPush,
} from "../git/version-control";
import { existsSync } from "node:fs";
import {
  VersionControlResponse,
  CommitFilesResponse,
  RetryPushResponse,
  type RepoStatus,
} from "@deverse/contracts";
import { pushToUserRemote } from "../github/push";

// A repo with no .git yet — full shape so the contract type stays non-optional.
const EMPTY_REPO: RepoStatus = {
  exists: false,
  branch: "",
  all_pushed: true,
  unpushed_count: 0,
  github_url: null,
  commits: [],
  uncommitted_changes: { count: 0, files: [] },
};

// Port of version_control_views.py — git history, changes, retry push.
export const versionControlRoutes = new Hono<{ Variables: AuthVariables }>();
versionControlRoutes.use("*", requireAuth);

function repoPaths(project: ProjectRow): Record<string, string> {
  const projectDir = getWorkspacePath(project.id);
  const paths: Record<string, string> = {};
  if (project.project_type === "full_stack_app") {
    paths.backend = path.join(projectDir, "backend");
  }
  paths.frontend = path.join(projectDir, "frontend");
  return paths;
}

// GET /api/projects/{id}/version-control/
versionControlRoutes.get("/:id/version-control/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);

  const repos: Record<string, RepoStatus> = {};
  for (const [name, repoPath] of Object.entries(repoPaths(project))) {
    if (!existsSync(path.join(repoPath, ".git"))) {
      repos[name] = EMPTY_REPO;
      continue;
    }
    const commits = await getCommits(repoPath, 50);
    const uncommitted = await getUncommittedFiles(repoPath);
    const branch = await getCurrentBranch(repoPath);
    const unpushed = await getUnpushedHashes(repoPath);

    const githubUrl =
      name === "backend"
        ? project.github_backend_repo_url
        : project.github_frontend_repo_url;
    const hasRemote = !!githubUrl;

    const taggedCommits = commits.map((commit) => ({
      ...commit,
      pushed_to_github: hasRemote ? !unpushed.has(commit.hash) : false,
    }));

    repos[name] = {
      exists: true,
      branch,
      all_pushed: unpushed.size === 0,
      unpushed_count: unpushed.size,
      github_url: githubUrl || null,
      commits: taggedCommits,
      uncommitted_changes: { count: uncommitted.length, files: uncommitted },
    };
  }

  return c.json(VersionControlResponse.parse({ repos, project_type: project.project_type }));
});

// GET /api/projects/{id}/version-control/commit-files/?commit=&repo=
versionControlRoutes.get("/:id/version-control/commit-files/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);

  const commitHash = c.req.query("commit");
  const repoName = c.req.query("repo") ?? "frontend";
  if (!commitHash) {
    return c.json({ error: "commit parameter required" }, 400);
  }
  const repoPath = repoPaths(project)[repoName];
  if (!repoPath) return c.json({ error: `Unknown repo: ${repoName}` }, 400);

  const files = await getCommitFiles(repoPath, commitHash);
  return c.json(CommitFilesResponse.parse({ hash: commitHash, files }));
});

// POST /api/projects/{id}/version-control/retry-push/?repo=
versionControlRoutes.post("/:id/version-control/retry-push/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);

  const repoName = c.req.query("repo") ?? "frontend";
  const repoPath = repoPaths(project)[repoName];
  if (!repoPath) return c.json({ error: `Unknown repo: ${repoName}` }, 400);

  const success = await autoPush(repoPath);
  if (!success) {
    return c.json(
      { status: "failed", error: "Push failed. Check git remote configuration." },
      500,
    );
  }

  // Phase 8 seam: a PUSH_COMPLETE SSE event would be published here.
  if (project.github_auto_push) {
    await pushToUserRemote(project, repoPath, repoName);
  }
  return c.json(RetryPushResponse.parse({ status: "pushed" }));
});

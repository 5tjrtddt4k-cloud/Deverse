import { Hono } from "hono";
import path from "node:path";
import { SignJWT, jwtVerify } from "jose";
import { eq } from "drizzle-orm";
import { db } from "../db/client";
import {
  projects,
  userGithubConnections,
  projectGithubRepos,
} from "../db/schema";
import { env } from "../config/env";
import { requireAuth, type AuthVariables } from "../auth/middleware";
import { getOwnedProject, notFound } from "../projects/owner";
import { getWorkspacePath } from "../files/utils";
import { encryptToken, decryptToken } from "./encryption";
import { GitHubAPI } from "./api";
import { exchangeGithubCode } from "../auth/oauth";
import { pushToUserRemote } from "./push";
import { getCommits } from "../git/version-control";
import {
  serializeConnection,
  serializeProjectRepo,
  validateCreateRepo,
} from "./serializers";

// Port of apps/github/views.py. The GitHub App install flow (installation
// tokens) is not part of the OSS default; the OAuth-token connect path is.
export const githubRoutes = new Hono<{ Variables: AuthVariables }>();

const STATE_KEY = new TextEncoder().encode(env.SECRET_KEY);
const frontendUrl = () => env.FRONTEND_URL;

async function makeState(
  userId: string,
  extra: Record<string, unknown> = {},
): Promise<string> {
  return new SignJWT({ user_id: userId, ...extra })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(STATE_KEY);
}

async function decodeState(state: string): Promise<Record<string, unknown>> {
  const { payload } = await jwtVerify(state, STATE_KEY);
  return payload as Record<string, unknown>;
}

function connectAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: env.GITHUB_OAUTH_CLIENT_ID,
    redirect_uri: env.GITHUB_OAUTH_REDIRECT_URI,
    scope: "repo read:user user:email",
    state,
  });
  return `https://github.com/login/oauth/authorize?${params}`;
}

// ── OAuth connect dance ─────────────────────────────────────────────────────

// GET /api/github/authorize/ — start OAuth connect (repo scope).
githubRoutes.get("/authorize/", requireAuth, async (c) => {
  const user = c.get("user");
  const existing = await db.query.userGithubConnections.findFirst({
    where: eq(userGithubConnections.user_id, user.id),
  });
  if (existing?.installation_id) {
    return c.redirect(`${frontendUrl()}/github/callback?status=already_connected`);
  }
  const state = await makeState(user.id, { next: c.req.query("next") ?? "" });
  return c.redirect(connectAuthUrl(state));
});

// GET /api/github/install/ — OSS has no GitHub App; behaves like authorize.
githubRoutes.get("/install/", requireAuth, async (c) => {
  const user = c.get("user");
  const state = await makeState(user.id, { next: c.req.query("next") ?? "" });
  return c.redirect(connectAuthUrl(state));
});

// GET /api/github/setup/ — GitHub App post-install callback (no-op for OSS).
githubRoutes.get("/setup/", (c) => {
  return c.redirect(`${frontendUrl()}/github/callback?status=installed`);
});

// GET /api/github/callback/ — handle OAuth connect callback.
githubRoutes.get("/callback/", async (c) => {
  const code = c.req.query("code");
  const state = c.req.query("state");
  const fe = frontendUrl();
  if (!code) return c.redirect(`${fe}/github/callback?status=error&error=missing_code`);
  if (!state) return c.redirect(`${fe}/github/callback?status=error&error=missing_state`);

  let userId: string | undefined;
  let nextUrl = "";
  try {
    const decoded = await decodeState(state);
    userId = decoded.user_id as string;
    nextUrl = (decoded.next as string) ?? "";
  } catch {
    return c.redirect(`${fe}/github/callback?status=error&error=invalid_state`);
  }
  if (!userId) {
    return c.redirect(`${fe}/github/callback?status=error&error=unauthenticated_oauth`);
  }

  const accessToken = await exchangeGithubCode(code);
  if (!accessToken) {
    return c.redirect(`${fe}/github/callback?status=error&error=token_exchange_failed`);
  }

  // Fetch the GitHub profile (login → github_username).
  const ghUser = await fetch("https://api.github.com/user", {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/vnd.github.v3+json",
    },
  }).then((r) => (r.ok ? r.json() : null)) as {
    id?: number;
    login?: string;
    avatar_url?: string;
  } | null;
  if (!ghUser) {
    return c.redirect(`${fe}/github/callback?status=error&error=user_info_failed`);
  }

  const values = {
    github_user_id: String(ghUser.id ?? ""),
    github_username: ghUser.login ?? "",
    github_avatar_url: ghUser.avatar_url ?? null,
    encrypted_token: encryptToken(accessToken),
    scopes: "repo,read:user,user:email",
  };
  const existing = await db.query.userGithubConnections.findFirst({
    where: eq(userGithubConnections.user_id, userId),
  });
  if (existing) {
    await db
      .update(userGithubConnections)
      .set(values)
      .where(eq(userGithubConnections.id, existing.id));
  } else {
    await db.insert(userGithubConnections).values({ user_id: userId, ...values });
  }

  let redirect = `${fe}/github/callback?status=success`;
  if (nextUrl) redirect += `&next=${encodeURIComponent(nextUrl)}`;
  return c.redirect(redirect);
});

// ── Connection management ───────────────────────────────────────────────────

// GET /api/github/connection/
githubRoutes.get("/connection/", requireAuth, async (c) => {
  const user = c.get("user");
  const conn = await db.query.userGithubConnections.findFirst({
    where: eq(userGithubConnections.user_id, user.id),
  });
  if (!conn) return c.json({ connected: false }, 404);
  return c.json(serializeConnection(conn));
});

// DELETE /api/github/connection/
githubRoutes.delete("/connection/", requireAuth, async (c) => {
  const user = c.get("user");
  const conn = await db.query.userGithubConnections.findFirst({
    where: eq(userGithubConnections.user_id, user.id),
  });
  if (!conn) return c.body(null, 404);

  // Best-effort token revocation (non-fatal).
  try {
    const token = decryptToken(conn.encrypted_token);
    const clientId = env.GITHUB_OAUTH_CLIENT_ID;
    const clientSecret = env.GITHUB_OAUTH_CLIENT_SECRET;
    if (clientId && clientSecret) {
      await new GitHubAPI(token).revokeToken(clientId, clientSecret);
    }
  } catch {
    /* ignore */
  }
  await db.delete(userGithubConnections).where(eq(userGithubConnections.id, conn.id));
  return c.body(null, 204);
});

// GET /api/github/repos/
githubRoutes.get("/repos/", requireAuth, async (c) => {
  const user = c.get("user");
  const conn = await db.query.userGithubConnections.findFirst({
    where: eq(userGithubConnections.user_id, user.id),
  });
  if (!conn) return c.json({ detail: "GitHub account not connected." }, 400);
  const repos = await new GitHubAPI(decryptToken(conn.encrypted_token)).getUserRepos();
  return c.json(repos);
});

// ── Project repo management ─────────────────────────────────────────────────

// GET /api/github/projects/{id}/github-repo/
githubRoutes.get("/projects/:project_id/github-repo/", requireAuth, async (c) => {
  const project = await getOwnedProject(c, c.req.param("project_id"));
  if (!project) return notFound(c);
  const link = await db.query.projectGithubRepos.findFirst({
    where: eq(projectGithubRepos.project_id, project.id),
  });
  if (!link) return c.json({ linked: false }, 404);
  return c.json(serializeProjectRepo(link));
});

// POST /api/github/projects/{id}/github-repo/ — link or create a repo.
githubRoutes.post("/projects/:project_id/github-repo/", requireAuth, async (c) => {
  const user = c.get("user");
  const project = await getOwnedProject(c, c.req.param("project_id"));
  if (!project) return notFound(c);

  const conn = await db.query.userGithubConnections.findFirst({
    where: eq(userGithubConnections.user_id, user.id),
  });
  if (!conn) return c.json({ detail: "GitHub account not connected." }, 400);
  const api = new GitHubAPI(decryptToken(conn.encrypted_token));

  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const validated = validateCreateRepo(body);
  if (!validated.ok) return c.json({ detail: validated.error }, 400);
  const data = validated.data;

  let repoFullName: string;
  let repoId: string;
  let repoUrl: string;

  if (data.create_new) {
    const repoData = await api.createRepo(data.new_repo_name, data.new_repo_private);
    if (!repoData) {
      return c.json({ detail: "Failed to create repository on GitHub." }, 500);
    }
    repoFullName = repoData.full_name;
    repoId = String(repoData.id);
    repoUrl = repoData.html_url;
  } else {
    repoFullName = data.repo_full_name;
    const [owner, repoName] = repoFullName.split("/");
    const repoData = await api.getRepo(owner!, repoName!);
    if (!repoData) return c.json({ detail: "Repository not found." }, 404);
    repoId = String(repoData.id);
    repoUrl = repoData.html_url;

    if (!(await api.isRepoEmpty(owner!, repoName!))) {
      if (body.confirm_overwrite !== true) {
        return c.json(
          { detail: "Repository is not empty. Please confirm overwrite to proceed." },
          409,
        );
      }
    }
  }

  // Upsert the project→repo link.
  const existing = await db.query.projectGithubRepos.findFirst({
    where: eq(projectGithubRepos.project_id, project.id),
  });
  let link;
  const linkValues = {
    repo_full_name: repoFullName,
    repo_id: repoId,
    repo_url: repoUrl,
    auto_push: true,
  };
  if (existing) {
    [link] = await db
      .update(projectGithubRepos)
      .set(linkValues)
      .where(eq(projectGithubRepos.id, existing.id))
      .returning();
  } else {
    [link] = await db
      .insert(projectGithubRepos)
      .values({ project_id: project.id, ...linkValues })
      .returning();
  }
  await db
    .update(projects)
    .set({ github_auto_push: true })
    .where(eq(projects.id, project.id));

  // Smart sync: push if the local repo already has commits.
  const repoPath = path.join(
    getWorkspacePath(project.id),
    project.project_type === "full_stack_app" ? "backend" : "frontend",
  );
  const commits = await getCommits(repoPath, 1);
  if (commits.length > 0) {
    const isForce = body.confirm_overwrite === true;
    void pushToUserRemote(project, repoPath, "system", true, isForce);
  }

  return c.json(serializeProjectRepo(link!), 201);
});

// PUT /api/github/projects/{id}/github-repo/ — toggle auto_push.
githubRoutes.put("/projects/:project_id/github-repo/", requireAuth, async (c) => {
  const project = await getOwnedProject(c, c.req.param("project_id"));
  if (!project) return notFound(c);
  const link = await db.query.projectGithubRepos.findFirst({
    where: eq(projectGithubRepos.project_id, project.id),
  });
  if (!link) return c.body(null, 404);

  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const autoPush = body.auto_push === undefined ? link.auto_push : body.auto_push === true;
  const [updated] = await db
    .update(projectGithubRepos)
    .set({ auto_push: autoPush })
    .where(eq(projectGithubRepos.id, link.id))
    .returning();
  await db
    .update(projects)
    .set({ github_auto_push: autoPush })
    .where(eq(projects.id, project.id));
  return c.json(serializeProjectRepo(updated!));
});

// DELETE /api/github/projects/{id}/github-repo/ — unlink.
githubRoutes.delete("/projects/:project_id/github-repo/", requireAuth, async (c) => {
  const project = await getOwnedProject(c, c.req.param("project_id"));
  if (!project) return notFound(c);
  const link = await db.query.projectGithubRepos.findFirst({
    where: eq(projectGithubRepos.project_id, project.id),
  });
  if (!link) return c.body(null, 404);
  await db.delete(projectGithubRepos).where(eq(projectGithubRepos.id, link.id));
  await db
    .update(projects)
    .set({ github_auto_push: false })
    .where(eq(projects.id, project.id));
  return c.body(null, 204);
});

// POST /api/github/projects/{id}/github-repo/push/ — manual push.
githubRoutes.post("/projects/:project_id/github-repo/push/", requireAuth, async (c) => {
  const project = await getOwnedProject(c, c.req.param("project_id"));
  if (!project) return notFound(c);
  const link = await db.query.projectGithubRepos.findFirst({
    where: eq(projectGithubRepos.project_id, project.id),
  });
  if (!link) return c.json({ detail: "No connected GitHub repository." }, 400);

  const repoName =
    (await c.req.json().catch(() => ({}) as Record<string, unknown>)).repo ??
    c.req.query("repo") ??
    "frontend";
  const repoPath = path.join(
    getWorkspacePath(project.id),
    repoName === "backend" && project.project_type === "full_stack_app"
      ? "backend"
      : "frontend",
  );

  const success = await pushToUserRemote(project, repoPath, "user", true);
  return success
    ? c.json({ detail: "Push successful" }, 200)
    : c.json({ detail: "Push failed" }, 500);
});

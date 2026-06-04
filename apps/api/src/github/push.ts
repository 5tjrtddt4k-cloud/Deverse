import { eq } from "drizzle-orm";
import { db } from "../db/client";
import {
  projects,
  projectGithubRepos,
  userGithubConnections,
} from "../db/schema";
import { decryptToken } from "./encryption";
import { runGit, getCurrentBranch } from "../git/version-control";

type ProjectRow = typeof projects.$inferSelect;

/**
 * Push the local repo to the user's connected GitHub repository.
 * Port of apps/github/push_service.push_to_user_remote (v2 OAuth-token path).
 * The SSE event emission is a Phase-8 seam (agent streaming) and is omitted.
 */
export async function pushToUserRemote(
  project: ProjectRow,
  repoPath: string,
  _agentType = "system",
  force = false,
  gitForce = false,
): Promise<boolean> {
  try {
    const repoLink = await db.query.projectGithubRepos.findFirst({
      where: eq(projectGithubRepos.project_id, project.id),
    });
    if (!repoLink) return false;
    if (!repoLink.auto_push && !force) return false;

    await db
      .update(projectGithubRepos)
      .set({ push_status: "pushing" })
      .where(eq(projectGithubRepos.id, repoLink.id));

    const connection = await db.query.userGithubConnections.findFirst({
      where: eq(userGithubConnections.user_id, project.user_id),
    });
    if (!connection) {
      await db
        .update(projectGithubRepos)
        .set({ push_status: "error" })
        .where(eq(projectGithubRepos.id, repoLink.id));
      return false;
    }
    const token = decryptToken(connection.encrypted_token);

    // Pass the token via http.extraheader (not in the URL) so it never lands
    // in git logs / credential helpers.
    const remoteUrl = `https://github.com/${repoLink.repo_full_name}.git`;
    const authValue = Buffer.from(`x-access-token:${token}`).toString("base64");
    const authHeader = `AUTHORIZATION: basic ${authValue}`;
    const branch = await getCurrentBranch(repoPath);

    const pushCmd = [
      "-c",
      `http.extraheader=${authHeader}`,
      "push",
      remoteUrl,
      branch,
    ];
    if (gitForce) pushCmd.push("--force");

    const { code } = await runGit(pushCmd, repoPath, 60_000);
    const success = code === 0;

    await db
      .update(projectGithubRepos)
      .set({
        push_status: success ? "success" : "error",
        ...(success ? { last_pushed_at: new Date().toISOString() } : {}),
      })
      .where(eq(projectGithubRepos.id, repoLink.id));

    return success;
  } catch {
    return false;
  }
}

import { GithubConnection, ProjectRepoLink } from "@deverse/contracts";
import type { userGithubConnections, projectGithubRepos } from "../db/schema";

// Mirrors apps/github/serializers.py field lists; validated against the contract.

type ConnectionRow = typeof userGithubConnections.$inferSelect;
type RepoRow = typeof projectGithubRepos.$inferSelect;

export function serializeConnection(conn: ConnectionRow) {
  return GithubConnection.parse({
    github_username: conn.github_username,
    github_avatar_url: conn.github_avatar_url,
    scopes: conn.scopes,
    installation_id: conn.installation_id,
    installed: !!conn.installation_id,
    created_at: conn.created_at,
    updated_at: conn.updated_at,
  });
}

export function serializeProjectRepo(repo: RepoRow) {
  return ProjectRepoLink.parse({
    id: repo.id,
    repo_full_name: repo.repo_full_name,
    repo_id: repo.repo_id,
    repo_url: repo.repo_url,
    auto_push: repo.auto_push,
    push_status: repo.push_status,
    last_pushed_at: repo.last_pushed_at,
    created_at: repo.created_at,
    updated_at: repo.updated_at,
  });
}

export interface CreateRepoInput {
  repo_full_name?: string;
  create_new?: boolean;
  new_repo_name?: string;
  new_repo_private?: boolean;
}

// Validates CreateProjectGitHubRepoSerializer rules.
export function validateCreateRepo(
  body: Record<string, unknown>,
): { ok: false; error: string } | { ok: true; data: Required<CreateRepoInput> } {
  const createNew = body.create_new === true;
  const repoFullName =
    typeof body.repo_full_name === "string" ? body.repo_full_name : "";
  const newRepoName =
    typeof body.new_repo_name === "string" ? body.new_repo_name : "";
  const newRepoPrivate =
    body.new_repo_private === undefined ? true : body.new_repo_private === true;

  if (createNew) {
    if (!newRepoName)
      return { ok: false, error: "new_repo_name is required when create_new is True." };
  } else {
    if (!repoFullName)
      return {
        ok: false,
        error: "repo_full_name is required when linking an existing repo.",
      };
  }
  return {
    ok: true,
    data: {
      repo_full_name: repoFullName,
      create_new: createNew,
      new_repo_name: newRepoName,
      new_repo_private: newRepoPrivate,
    },
  };
}

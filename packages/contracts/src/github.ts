import { z } from "zod";

// GitHub wire shapes — serializeConnection / serializeProjectRepo + the repo
// listing from apps/api/src/github, consumed by the project settings UI.

export const GithubConnection = z.object({
  github_username: z.string(),
  github_avatar_url: z.string().nullable(),
  scopes: z.string(),
  installation_id: z.string().nullable(),
  installed: z.boolean(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});
export type GithubConnection = z.infer<typeof GithubConnection>;

// A repo from the GitHub API (rich object; we pin the fields the UI uses).
export const GithubRepo = z
  .object({
    id: z.number(),
    full_name: z.string(),
  })
  .passthrough();
export type GithubRepo = z.infer<typeof GithubRepo>;

export const ProjectRepoLink = z.object({
  id: z.string(),
  repo_full_name: z.string(),
  repo_id: z.union([z.number(), z.string()]).nullable(),
  repo_url: z.string(),
  auto_push: z.boolean(),
  push_status: z.string().nullable(),
  last_pushed_at: z.string().nullable(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});
export type ProjectRepoLink = z.infer<typeof ProjectRepoLink>;

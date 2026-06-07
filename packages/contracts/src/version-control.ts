import { z } from "zod";

// Version-control wire shapes — what apps/api/src/projects/version-control-routes
// returns and the web's VersionControlStore + tabs consume.

export const Commit = z.object({
  hash: z.string(),
  message: z.string(),
  date: z.string(),
  author: z.string(),
  files_changed_count: z.number(),
  pushed_to_github: z.boolean(),
});
export type Commit = z.infer<typeof Commit>;

export const UncommittedFile = z.object({
  status: z.string(), // "M" | "A" | "D" | "??"
  path: z.string(),
});
export type UncommittedFile = z.infer<typeof UncommittedFile>;

export const CommitFile = z.object({
  status: z.string(), // "A" | "M" | "D"
  path: z.string(),
});
export type CommitFile = z.infer<typeof CommitFile>;

export const RepoStatus = z.object({
  exists: z.boolean(),
  branch: z.string(),
  all_pushed: z.boolean(),
  unpushed_count: z.number(),
  github_url: z.string().nullable(),
  commits: z.array(Commit),
  uncommitted_changes: z.object({
    count: z.number(),
    files: z.array(UncommittedFile),
  }),
});
export type RepoStatus = z.infer<typeof RepoStatus>;

export const VersionControlResponse = z.object({
  repos: z.record(z.string(), RepoStatus),
  project_type: z.string(),
});
export type VersionControlResponse = z.infer<typeof VersionControlResponse>;

export const CommitFilesResponse = z.object({
  hash: z.string(),
  files: z.array(CommitFile),
});
export type CommitFilesResponse = z.infer<typeof CommitFilesResponse>;

export const RetryPushResponse = z.object({
  status: z.string(),
});
export type RetryPushResponse = z.infer<typeof RetryPushResponse>;

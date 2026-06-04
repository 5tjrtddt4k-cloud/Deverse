import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { uuidPk, createdAt, updatedAt } from "./_shared";
import { users } from "./users";
import { projects } from "./projects";

// apps/github/models.py

// UserGitHubConnection — db_table = 'user_github_connections'. OneToOne with User.
export const userGithubConnections = sqliteTable("user_github_connections", {
  id: uuidPk(),
  user_id: text("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  github_user_id: text("github_user_id").notNull(),
  github_username: text("github_username").notNull(),
  github_avatar_url: text("github_avatar_url"),
  encrypted_token: text("encrypted_token").notNull(),
  scopes: text("scopes").notNull().default("read:user,user:email"),
  installation_id: text("installation_id"),
  created_at: createdAt(),
  updated_at: updatedAt(),
});

// ProjectGitHubRepo — db_table = 'project_github_repos'. OneToOne with Project.
export const projectGithubRepos = sqliteTable("project_github_repos", {
  id: uuidPk(),
  project_id: text("project_id")
    .notNull()
    .unique()
    .references(() => projects.id, { onDelete: "cascade" }),
  repo_full_name: text("repo_full_name").notNull(),
  repo_id: text("repo_id").notNull(),
  repo_url: text("repo_url").notNull(),
  auto_push: integer("auto_push", { mode: "boolean" }).notNull().default(true),
  push_status: text("push_status", {
    enum: ["idle", "pushing", "success", "error"],
  })
    .notNull()
    .default("idle"),
  last_pushed_at: text("last_pushed_at"),
  created_at: createdAt(),
  updated_at: updatedAt(),
});

import { z } from "zod";

// Project wire shapes — the source of truth for what apps/api serializes
// (serializeProject / serializeProjectStatus / serializeDeployment) and what
// apps/web consumes. snake_case to match the API exactly.

/** Project lifecycle states (mirrors Project.status in the DB). */
export const ProjectStatus = z.enum([
  "pending",
  "initializing",
  "cloning_repos",
  "creating_containers",
  "installing_dependencies",
  "starting_services",
  "ready",
  "failed",
  "stopped",
]);
export type ProjectStatus = z.infer<typeof ProjectStatus>;

export const ProjectType = z.enum([
  "full_stack_app",
  "frontend_only",
  "data_visualizer",
  "slides",
]);
export type ProjectType = z.infer<typeof ProjectType>;

/** Artifact types scaffoldable inside a bun_monorepo workspace (see plan §5). */
export const ArtifactType = z.enum(["webapp", "api", "dashboard", "slides"]);
export type ArtifactType = z.infer<typeof ArtifactType>;

export const Deployment = z.object({
  id: z.string(),
  environment: z.enum(["development", "staging", "production"]),
  frontend_url: z.string(),
  backend_url: z.string(),
  custom_domain: z.string().nullable(),
  ssl_enabled: z.boolean(),
  is_active: z.boolean(),
  created_at: z.string(),
});
export type Deployment = z.infer<typeof Deployment>;

// Full project record — serializeProject's output.
export const ProjectSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  project_type: ProjectType,
  stack_type: z.string().nullable(),
  theme_id: z.string(),
  theme_config: z.record(z.string(), z.unknown()),
  data_schema_cache: z.unknown().nullable(),
  repo_url: z.string(),
  status: ProjectStatus,
  progress: z.number(),
  current_step: z.string(),
  error_message: z.string(),
  pod_name: z.string(),
  backend_container_name: z.string(),
  frontend_container_name: z.string(),
  backend_port: z.number().nullable(),
  frontend_port: z.number(),
  aws_instance_id: z.string(),
  deployments: z.array(Deployment),
  created_at: z.string(),
  updated_at: z.string(),
});
export type Project = z.infer<typeof ProjectSchema>;

// Lightweight status payload — serializeProjectStatus's output (polled by /setup).
export const ProjectStatusView = z.object({
  id: z.string(),
  name: z.string(),
  project_type: ProjectType,
  stack_type: z.string().nullable(),
  theme_id: z.string(),
  theme_config: z.record(z.string(), z.unknown()),
  status: ProjectStatus,
  progress: z.number(),
  current_step: z.string(),
  error_message: z.string(),
  backend_port: z.number().nullable(),
  frontend_port: z.number(),
  deployments: z.array(Deployment),
  updated_at: z.string(),
});
export type ProjectStatusView = z.infer<typeof ProjectStatusView>;

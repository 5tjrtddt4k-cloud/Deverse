import { z } from "zod";

/** Project lifecycle states (mirrors the existing backend Project.status). */
export const ProjectStatus = z.enum([
  "pending",
  "initializing",
  "ready",
  "failed",
  "stopped",
]);
export type ProjectStatus = z.infer<typeof ProjectStatus>;

/** Artifact types scaffoldable inside a bun_monorepo workspace (see plan §5). */
export const ArtifactType = z.enum(["webapp", "api", "dashboard", "slides"]);
export type ArtifactType = z.infer<typeof ArtifactType>;

export const ProjectSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  description: z.string().default(""),
  stackType: z.literal("bun_monorepo").default("bun_monorepo"),
  status: ProjectStatus,
  createdAt: z.string().datetime(),
});
export type Project = z.infer<typeof ProjectSchema>;

/** Payload for creating a project. */
export const CreateProjectInput = ProjectSchema.pick({
  name: true,
  description: true,
});
export type CreateProjectInput = z.infer<typeof CreateProjectInput>;

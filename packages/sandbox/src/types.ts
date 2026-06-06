// The Sandbox contract — the runtime seam (plan §6/§7).
//
// One interface, two drivers:
//   - SubprocessSandbox (open, default) — runs the generated bun-monorepo workspace
//     as a host process tree. No containers. SQLite. localhost ports. Ships here.
//   - CloudSandbox — Podman + Traefik + EFS + multi-tenant. Lives in the PRIVATE
//     cloud-ops repo (@deverse/cloud), loaded only in the hosted deployment. It is
//     operational infra for running deverse.app, not a withheld product feature.
//
// api + agent-core depend on THIS interface, never on a concrete driver.

import type { ArtifactType } from "@deverse/contracts";

export type SandboxDriver = "local" | "cloud";

export interface ExecResult {
  code: number;
  stdout: string;
  stderr: string;
}

export interface ScaffoldResult {
  /** Artifact id (kebab-case), e.g. "main-app". */
  id: string;
  type: ArtifactType;
  /** Dev-server port allocated inside the workspace. */
  port: number;
  /** Served base path, e.g. "/artifacts/main-app/". */
  basePath: string;
}

/**
 * A workspace runtime. One workspace == one generated bun monorepo
 * (router.ts entry point + on-demand artifacts). See plan §5.
 */
export interface Sandbox {
  /** Create the workspace (clone the workspace-base template, install). */
  createWorkspace(projectId: string): Promise<{ path: string }>;

  /** Scaffold an artifact from a template, start its dev server, register it. */
  scaffoldArtifact(
    projectId: string,
    type: ArtifactType,
    name: string,
  ): Promise<ScaffoldResult>;

  /** Run a command inside the workspace. */
  exec(projectId: string, cmd: string[]): Promise<ExecResult>;

  /** Resolve the project's live preview URL. */
  getPreviewUrl(projectId: string): Promise<string>;

  /** Stop and clean up the workspace. */
  teardown(projectId: string): Promise<void>;

  /**
   * Restart artifact dev server(s) — the "frontend" restart. With no `type`,
   * restarts every visual artifact (webapp/dashboard/slides). Returns how many
   * were restarted. Used by the editor's restart-frontend action.
   */
  restartArtifact(
    projectId: string,
    type?: ArtifactType,
  ): Promise<{ restarted: number }>;

  /**
   * Absolute path to a target's process log, or null if none exists yet.
   * target "backend" → the api artifact; "frontend" → the first visual artifact;
   * falls back to the router log. Used by the logs SSE endpoint.
   */
  logFilePath(
    projectId: string,
    target: "backend" | "frontend",
  ): Promise<string | null>;
}

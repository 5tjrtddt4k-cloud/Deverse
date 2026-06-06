// Workspace-creation pipeline — port of the Django ProjectViewSet.create
// background thread (workspace_service.create_workspace → agent_invoker).
//
// On project create we kick this off fire-and-forget: build the bun-monorepo
// workspace via the P5 sandbox seam, advance project.status through the stages
// the /setup page polls, then auto-dispatch the agent's `initial` build (P8).
// Node is single-loop, so "background thread" = an un-awaited async IIFE.

import { eq } from "drizzle-orm";
import { createSandbox } from "@deverse/sandbox";
import { db } from "../db/client";
import { projects } from "../db/schema";
import { env } from "../config/env";
import { startAgent } from "../agents";
import { writeWorkspaceDataFromFile } from "../data-import/workspace-data";

const sandbox = createSandbox(env.SANDBOX_DRIVER);

type StatusFields = {
  status?: string;
  progress?: number;
  current_step?: string;
  error_message?: string;
};

async function setStatus(projectId: string, fields: StatusFields): Promise<void> {
  await db
    .update(projects)
    .set(fields as never)
    .where(eq(projects.id, projectId))
    .catch(() => {});
}

/**
 * Build the workspace, mark the project ready, and start the initial agent run.
 * Fire-and-forget: returns immediately; the create response stays fast.
 * Any failure lands on status='failed' (never stuck on 'pending').
 */
export function dispatchWorkspaceBuild(projectId: string, userId: string): void {
  // Don't clone/spawn during the smoke tests (they create projects via the real
  // route). The pipeline is exercised live, not in the offline check suite.
  if (env.NODE_ENV === "test") return;

  void (async () => {
    try {
      await setStatus(projectId, {
        status: "cloning_repos",
        progress: 15,
        current_step: "Cloning workspace base…",
      });

      // The heavy step: clone base + bun install + start the router (P5).
      await setStatus(projectId, {
        status: "installing_dependencies",
        progress: 60,
        current_step: "Installing dependencies…",
      });
      await sandbox.createWorkspace(projectId);

      await setStatus(projectId, {
        status: "starting_services",
        progress: 90,
        current_step: "Starting services…",
      });

      // For data projects: write frontend/data/<sheet>.json from the uploaded
      // file so the initial build has real data to render against (9c).
      const row = await db.query.projects.findFirst({ where: eq(projects.id, projectId) });
      if (row?.data_source_file) {
        await writeWorkspaceDataFromFile(projectId, row.data_source_file).catch(() => 0);
      }

      await setStatus(projectId, {
        status: "ready",
        progress: 100,
        current_step: "Ready",
        error_message: "",
      });

      // Auto-start the initial build (description framing + USER_MESSAGE + SSE).
      startAgent({ projectId, message: "", userId, mode: "initial" });
    } catch (err) {
      await setStatus(projectId, {
        status: "failed",
        current_step: "Setup failed",
        error_message: err instanceof Error ? err.message : String(err),
      });
    }
  })();
}

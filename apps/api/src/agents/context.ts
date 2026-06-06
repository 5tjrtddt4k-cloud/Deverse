// buildAgentContext — port of apps/agents/views.build_agent_context.
//
// Builds the ProjectContext (the contextSchema payload) handed to the
// orchestrator and inherited by every sub-agent. NOT sent to the LLM — tools
// read it via runtime.context. The publish_fn seam is attached by the run
// manager (= session.publish), so sub-agents spawned via spawn_phase_executor
// fan their events onto the same SSE session.

import path from "node:path";
import type { ProjectContext } from "@deverse/agent-core";
import { getWorkspacePath } from "../files/utils";
import type { ProjectRow } from "../projects/owner";

export interface BuildContextOptions {
  project: ProjectRow;
  userId: string;
  threadId: string;
  resumeAnswer?: string | null;
  runId?: string | null;
}

export function buildAgentContext(opts: BuildContextOptions): ProjectContext {
  const { project, userId, threadId, resumeAnswer = null, runId = null } = opts;

  // getWorkspacePath mirrors Django's project-{id} layout under the workspace dir.
  const workspacePath = getWorkspacePath(String(project.id));

  return {
    user_id: userId,
    project_id: String(project.id),
    thread_id: threadId,

    workspace_path: workspacePath,
    backend_path: path.join(workspacePath, "backend"),
    frontend_path: path.join(workspacePath, "frontend"),
    artifacts_path: path.join(workspacePath, "deverse_artifacts"),

    pod_name: project.pod_name || "",
    backend_container: project.backend_container_name || "",
    frontend_container: project.frontend_container_name || "",
    backend_port: project.backend_port ?? 8000,
    frontend_port: project.frontend_port ?? 3000,

    project_type: project.project_type ?? "full_stack_app",
    stack_type: project.stack_type ?? null,

    resume_answer: resumeAnswer,
    run_id: runId,
  };
}

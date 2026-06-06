// Port of all agent constructors (feat/bun-monorepo):
//   orchestrator, planner, web_builder, api_builder, dashboard_builder,
//   slides_builder, coder, backend (legacy), frontend (legacy).
//
// Each follows the same pattern as the Python create_*_agent() functions.
// createOrchestrator is also exported here to avoid a separate file.

import type { ProjectType } from "../prompt-resolver.js";
import { createDeverseAgent } from "./factory.js";
import { FILESYSTEM_TOOLS } from "../tools/file-system.js";
import { TASK_TOOLS } from "../tools/task.js";
import { CODE_TOOLS } from "../tools/code.js";
import { WORKSPACE_TOOLS } from "../tools/workspace.js";
import { PLANNER_CLARIFICATION_TOOLS } from "../tools/clarification.js";
import { generateDesignSystem } from "../tools/design.js";
import { think } from "../tools/common.js";
import {
  ORCHESTRATOR_TOOLS,
  spawnPhaseExecutor,
  concurrentPhaseExecutor,
} from "../tools/orchestrator.js";

// ── orchestrator ──────────────────────────────────────────────────────────────

/**
 * Orchestrator agent — root agent invoked by the run manager.
 * NOTE: Orchestrator does NOT have ask_user. All clarifications go through the Planner.
 */
export async function createOrchestrator(
  projectType: ProjectType = "full_stack_app",
  stackType?: string,
) {
  return createDeverseAgent({
    agentType: "orchestrator",
    tools: ORCHESTRATOR_TOOLS,
    projectType,
    stackType,
    includePiiProtection: true,
  });
}

// ── planner ───────────────────────────────────────────────────────────────────

export async function createPlannerAgent(
  projectType: ProjectType = "full_stack_app",
  stackType?: string,
) {
  return createDeverseAgent({
    agentType: "planner",
    tools: [
      ...FILESYSTEM_TOOLS,
      ...PLANNER_CLARIFICATION_TOOLS,
      generateDesignSystem,
      think,
    ],
    projectType,
    stackType,
    includePiiProtection: false,
  });
}

// ── bun_monorepo specialist builders ─────────────────────────────────────────

export async function createWebBuilder(
  projectType: ProjectType = "full_stack_app",
  stackType?: string,
) {
  return createDeverseAgent({
    agentType: "web_builder",
    tools: [
      ...FILESYSTEM_TOOLS, ...CODE_TOOLS, ...TASK_TOOLS, ...WORKSPACE_TOOLS,
      spawnPhaseExecutor, concurrentPhaseExecutor,
    ],
    projectType,
    stackType,
    includePiiProtection: false,
  });
}

export async function createApiBuilder(
  projectType: ProjectType = "full_stack_app",
  stackType?: string,
) {
  return createDeverseAgent({
    agentType: "api_builder",
    tools: [
      ...FILESYSTEM_TOOLS, ...CODE_TOOLS, ...TASK_TOOLS, ...WORKSPACE_TOOLS,
      spawnPhaseExecutor, concurrentPhaseExecutor,
    ],
    projectType,
    stackType,
    includePiiProtection: false,
  });
}

export async function createDashboardBuilder(
  projectType: ProjectType = "data_visualizer",
  stackType?: string,
) {
  return createDeverseAgent({
    agentType: "dashboard_builder",
    tools: [
      ...FILESYSTEM_TOOLS, ...CODE_TOOLS, ...TASK_TOOLS, ...WORKSPACE_TOOLS,
      spawnPhaseExecutor, concurrentPhaseExecutor,
    ],
    projectType,
    stackType,
    includePiiProtection: false,
  });
}

export async function createSlidesBuilder(
  projectType: ProjectType = "slides",
  stackType?: string,
) {
  return createDeverseAgent({
    agentType: "slides_builder",
    tools: [
      ...FILESYSTEM_TOOLS, ...CODE_TOOLS, ...TASK_TOOLS, ...WORKSPACE_TOOLS,
      spawnPhaseExecutor, concurrentPhaseExecutor,
    ],
    projectType,
    stackType,
    includePiiProtection: false,
  });
}

export async function createCoderAgent(
  projectType: ProjectType = "full_stack_app",
  stackType?: string,
) {
  return createDeverseAgent({
    agentType: "coder",
    tools: [
      ...FILESYSTEM_TOOLS, ...CODE_TOOLS, ...TASK_TOOLS, ...WORKSPACE_TOOLS,
      spawnPhaseExecutor, concurrentPhaseExecutor,
    ],
    projectType,
    stackType,
    includePiiProtection: false,
  });
}

// ── legacy django_nextjs builders ─────────────────────────────────────────────

export async function createBackendAgent(
  projectType: ProjectType = "full_stack_app",
  stackType?: string,
) {
  return createDeverseAgent({
    agentType: "backend",
    tools: [...FILESYSTEM_TOOLS, ...CODE_TOOLS, ...TASK_TOOLS],
    projectType,
    stackType,
    includePiiProtection: false,
  });
}

export async function createFrontendAgent(
  projectType: ProjectType = "full_stack_app",
  stackType?: string,
) {
  return createDeverseAgent({
    agentType: "frontend",
    tools: [...FILESYSTEM_TOOLS, ...CODE_TOOLS, ...TASK_TOOLS],
    projectType,
    stackType,
    includePiiProtection: false,
  });
}

// @deverse/agent-core — the agent brain (Phase 7+).

export const AGENT_CORE_VERSION = "0.0.0";

// ── Prompts + resolver (Phase 6) ─────────────────────────────────────────────
export {
  getPromptPath,
  resolvePrompt,
  type AgentType,
  type ProjectType,
} from "./prompt-resolver.js";

export {
  getOptimizerSystemPrompt,
  type OptimizerProjectType,
  type OptimizerOptions,
} from "./optimizer-prompt.js";

export { getSketchInterpreterSystemPrompt } from "./sketch-prompt.js";

// ── Context schema + helpers (Phase 7) ───────────────────────────────────────
export {
  ProjectContextSchema,
  type ProjectContext,
  resolvePath,
  isPathSafe,
  AgentToolResult,
  ToolStatus,
  atomicWrite,
  toolResultToString,
} from "./context.js";

// ── Runtime utilities ─────────────────────────────────────────────────────────
export {
  modelCircuitBreaker,
  CircuitOpenError,
  wrapModelError,
  exponentialBackoff,
  isRetryableError,
  type CircuitBreaker,
} from "./runtime/retry.js";

export {
  getCheckpointer,
  clearThreadCheckpoint,
} from "./runtime/checkpointer.js";

// ── Config ────────────────────────────────────────────────────────────────────
export { getConfiguredModel } from "./config/model.js";
export { buildMiddlewareStack } from "./config/middleware.js";
export { getAgentLimits, AGENT_LIMITS } from "./config/limits.js";

// ── Tools ─────────────────────────────────────────────────────────────────────
export { FILESYSTEM_TOOLS } from "./tools/file-system.js";
export { TASK_TOOLS, updateTaskStatus, batchUpdateTasks } from "./tools/task.js";
export { CODE_TOOLS, runBash } from "./tools/code.js";
export { generateDesignSystem } from "./tools/design.js";
export { think } from "./tools/common.js";
export {
  createAskUserTool,
  askUserPlanner,
  PLANNER_CLARIFICATION_TOOLS,
} from "./tools/clarification.js";
export { WORKSPACE_TOOLS, scaffoldArtifact, readProjectContext } from "./tools/workspace.js";
export {
  ORCHESTRATOR_TOOLS,
  invokePlanningAgent,
  spawnPhaseExecutor,
  concurrentPhaseExecutor,
  getProjectStructure,
} from "./tools/orchestrator.js";

// ── Agents (Phase 7) ─────────────────────────────────────────────────────────
export { createDeverseAgent } from "./graph/factory.js";
export {
  createOrchestrator,
  createPlannerAgent,
  createWebBuilder,
  createApiBuilder,
  createDashboardBuilder,
  createSlidesBuilder,
  createCoderAgent,
  createBackendAgent,
  createFrontendAgent,
} from "./graph/builders.js";

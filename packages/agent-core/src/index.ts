// @deverse/agent-core — the agent brain (Phase 3 skeleton).
//
// Ports from the existing backend (feat/bun-monorepo branch):
//   - orchestrator/planner + stack-aware builder agents  -> src/graph/*
//   - tools/* (file_system, code, task, design, clarify)  -> src/tools/*
//   - tools/workspace_tools.py (scaffold_artifact, ...)    -> src/tools/workspace.ts
//   - prompts/{full_stack_app,frontend_only,...}           -> src/prompts/*
//   - utils/prompt_resolver.py                             -> src/prompt-resolver.ts
//
// Built on @langchain/langgraph (JS). The prompts + resolver land first; the
// graph and tools drop into the slots above.

export const AGENT_CORE_VERSION = "0.0.0";

export {
  getPromptPath,
  resolvePrompt,
  type AgentType,
  type ProjectType,
} from "./prompt-resolver";

export {
  getOptimizerSystemPrompt,
  type OptimizerProjectType,
  type OptimizerOptions,
} from "./optimizer-prompt";

export { getSketchInterpreterSystemPrompt } from "./sketch-prompt";

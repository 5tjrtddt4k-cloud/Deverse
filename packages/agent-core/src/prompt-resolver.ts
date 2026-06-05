import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Port of apps/agents/utils/prompt_resolver.py (feat/bun-monorepo).
//
// Resolve a prompt file based on project_type and stack_type. Lookup order
// (most specific first), matching the Django resolver exactly:
//   1. prompts/{agent}/{project_type}/{stack_type}/prompt.md  (most specific)
//   2. prompts/{agent}/{project_type}/prompt.md               (type-level)
//   3. prompts/{agent}/prompt.md                              (default fallback)
//
// The Django layout was {agent}/prompts/{project_type}/...; here the package
// dir is already `prompts/`, so the intermediate `prompts/` segment is dropped.

const PROMPTS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "prompts");

/** Builder + coordinator agents that load a prompt via the resolver. */
export type AgentType =
  | "orchestrator"
  | "planner"
  | "web_builder"
  | "api_builder"
  | "dashboard_builder"
  | "slides_builder"
  | "coder"
  // legacy single-prompt agents (Django/Next split, pre bun_monorepo)
  | "backend"
  | "frontend";

/** Project types that select a project-type-specific prompt. */
export type ProjectType =
  | "full_stack_app"
  | "frontend_only"
  | "data_visualizer"
  | "slides";

/**
 * Resolve the prompt file path for an agent given project type and stack.
 *
 * Mirrors get_prompt_path(): returns the default fallback path even when it
 * does not exist on disk — callers decide how to handle a missing file.
 */
export function getPromptPath(
  agentType: AgentType | string,
  projectType: ProjectType | string = "full_stack_app",
  stackType?: string | null,
): string {
  const baseDir = path.join(PROMPTS_DIR, agentType);

  // Try most specific first: project_type + stack_type.
  if (stackType) {
    const specific = path.join(baseDir, projectType, stackType, "prompt.md");
    if (existsSync(specific)) return specific;
  }

  // Try project_type level.
  const typeLevel = path.join(baseDir, projectType, "prompt.md");
  if (existsSync(typeLevel)) return typeLevel;

  // Fallback to default.
  return path.join(baseDir, "prompt.md");
}

const cache = new Map<string, string>();

/**
 * Resolve and read the prompt content for an agent given project type and
 * stack. Throws if the resolved path does not exist (e.g. an agent/project
 * combination that has no default prompt.md).
 */
export function resolvePrompt(
  agentType: AgentType | string,
  projectType: ProjectType | string = "full_stack_app",
  stackType?: string | null,
): string {
  const promptPath = getPromptPath(agentType, projectType, stackType);
  const cached = cache.get(promptPath);
  if (cached !== undefined) return cached;
  const content = readFileSync(promptPath, "utf-8");
  cache.set(promptPath, content);
  return content;
}

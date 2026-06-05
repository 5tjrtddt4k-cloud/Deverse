import path from "node:path";
import { fileURLToPath } from "node:url";
import { getPromptPath, resolvePrompt } from "./prompt-resolver";

// Fast, no-network checks for the prompt resolver: verify the lookup order
// (stack → project_type → default) and that every shipped agent/project-type
// combination resolves to a real, non-empty prompt.

const PROMPTS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "prompts");
const rel = (p: string) => path.relative(PROMPTS_DIR, p);

let passed = 0;
const ok = (c: boolean, l: string) => {
  if (!c) throw new Error(`FAILED: ${l}`);
  passed++;
  console.log(`✓ ${l}`);
};

// 1. Project-type-level resolution for each agent that has the combo on disk.
const typeLevel: Array<[string, string]> = [
  ["orchestrator", "full_stack_app"],
  ["orchestrator", "frontend_only"],
  ["orchestrator", "data_visualizer"],
  ["orchestrator", "slides"],
  ["planner", "full_stack_app"],
  ["planner", "frontend_only"],
  ["planner", "data_visualizer"],
  ["planner", "slides"],
  ["web_builder", "full_stack_app"],
  ["web_builder", "frontend_only"],
  ["api_builder", "full_stack_app"],
  ["dashboard_builder", "data_visualizer"],
  ["dashboard_builder", "full_stack_app"],
  ["slides_builder", "slides"],
  ["slides_builder", "full_stack_app"],
  ["coder", "full_stack_app"],
];
for (const [agent, ptype] of typeLevel) {
  const p = getPromptPath(agent, ptype);
  ok(rel(p) === path.join(agent, ptype, "prompt.md"), `${agent} → ${ptype} resolves to type-level prompt`);
  ok(resolvePrompt(agent, ptype).trim().length > 0, `${agent} → ${ptype} content is non-empty`);
}

// 2. Default fallback: agents with a top-level prompt.md, asked for a project
//    type they have no specific prompt for, fall back to {agent}/prompt.md.
ok(
  rel(getPromptPath("orchestrator", "nonexistent_type")) === path.join("orchestrator", "prompt.md"),
  "orchestrator → unknown type falls back to default prompt",
);
ok(
  rel(getPromptPath("coder", "data_visualizer")) === path.join("coder", "prompt.md"),
  "coder → data_visualizer (no specific) falls back to default prompt",
);
ok(resolvePrompt("backend").trim().length > 0, "backend resolves to its legacy default prompt");
ok(resolvePrompt("frontend").trim().length > 0, "frontend resolves to its legacy default prompt");

// 3. Default project_type is full_stack_app (matches the Python signature).
ok(
  rel(getPromptPath("planner")) === path.join("planner", "full_stack_app", "prompt.md"),
  "planner with no project_type defaults to full_stack_app",
);

// 4. stack_type is tried first but, with no stack subdirs shipped, falls
//    through to the project-type level (faithful no-op, matching Django).
ok(
  rel(getPromptPath("web_builder", "full_stack_app", "bun_monorepo")) ===
    path.join("web_builder", "full_stack_app", "prompt.md"),
  "stack_type with no stack subdir falls through to project-type level",
);

console.log(`\n✓ all ${passed} agent-core prompt-resolver checks passed`);

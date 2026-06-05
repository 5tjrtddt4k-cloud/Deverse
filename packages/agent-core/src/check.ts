import path from "node:path";
import { fileURLToPath } from "node:url";
import { getPromptPath, resolvePrompt } from "./prompt-resolver";
import { getOptimizerSystemPrompt } from "./optimizer-prompt";
import { getSketchInterpreterSystemPrompt } from "./sketch-prompt";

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

// 2b. Missing file degrades gracefully (mirrors _load_system_prompt), e.g.
//     web_builder has no top-level prompt.md, so an unknown project type has
//     no file to resolve.
ok(
  resolvePrompt("web_builder", "nonexistent_type") === "You are the web_builder agent.",
  "missing prompt file degrades to default sentence",
);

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

// 5. Optimizer prompt (template-fill, project-type-aware) — parity with
//    optimizer.py: placeholders are filled, sections swap per project type /
//    theme / image context, and no `{placeholder}` tokens leak through.
const fsApp = getOptimizerSystemPrompt("full_stack_app");
ok(fsApp.includes("Full-Stack Web Application"), "optimizer full_stack_app uses full-stack type label");
ok(fsApp.includes("USER ROLES") && fsApp.includes("KEY DATA ENTITIES"), "optimizer full_stack_app uses roles + entities sections");
ok(!/\{[a-z_]+\}/.test(fsApp), "optimizer leaves no unfilled {placeholder} tokens");

const feOnly = getOptimizerSystemPrompt("frontend_only");
ok(feOnly.includes("Frontend-Only Website"), "optimizer frontend_only uses frontend type label");
ok(feOnly.includes("TARGET AUDIENCE") && feOnly.includes("CONTENT AND DATA"), "optimizer frontend_only swaps to audience + content sections");

ok(getOptimizerSystemPrompt("full_stack_app").includes("DESIGN AND AESTHETICS"), "optimizer (no theme) includes the design/aesthetics section");
ok(getOptimizerSystemPrompt("full_stack_app", { themeActive: true }).includes("LAYOUT AND STRUCTURE"), "optimizer (theme active) swaps to layout-only section");
ok(!getOptimizerSystemPrompt("full_stack_app").includes("REFERENCE IMAGE INSTRUCTIONS"), "optimizer omits image section when no image context");
ok(getOptimizerSystemPrompt("full_stack_app", { imageContext: "a dashboard" }).includes("COMPONENT-BY-COMPONENT"), "optimizer (image, no theme) injects component extraction instructions");
ok(getOptimizerSystemPrompt("full_stack_app", { themeActive: true, imageContext: "a dashboard" }).includes("LAYOUT AND STRUCTURE ONLY"), "optimizer (image + theme) injects layout-only extraction");

// 6. Sketch-interpreter prompt — base content + the context-append behavior.
const sketchBase = getSketchInterpreterSystemPrompt();
ok(sketchBase.startsWith("You are a UI/UX design interpreter."), "sketch interpreter returns the base prompt");
ok(!sketchBase.includes("Additional context from the user:"), "sketch interpreter omits context line when none given");
const sketchCtx = getSketchInterpreterSystemPrompt("dark mode, mobile-first");
ok(
  sketchCtx === `${sketchBase}\n\nAdditional context from the user: dark mode, mobile-first`,
  "sketch interpreter appends user context",
);

console.log(`\n✓ all ${passed} agent-core prompt-resolver checks passed`);

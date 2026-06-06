// Phase 7 smoke checks — no network, no LLM calls.
// Verifies the agent factory + middleware/context plumbing is wired correctly.

import { buildMiddlewareStack } from "./config/middleware.js";
import { getAgentLimits, CONTEXT_SETTINGS } from "./config/limits.js";
import { ProjectContextSchema, AgentToolResult, ToolStatus, resolvePath, isPathSafe, atomicWrite } from "./context.js";
import { think } from "./tools/common.js";
import { FILESYSTEM_TOOLS } from "./tools/file-system.js";
import { TASK_TOOLS } from "./tools/task.js";
import { CODE_TOOLS } from "./tools/code.js";
import { WORKSPACE_TOOLS } from "./tools/workspace.js";
import { PLANNER_CLARIFICATION_TOOLS } from "./tools/clarification.js";
import { ORCHESTRATOR_TOOLS } from "./tools/orchestrator.js";
import { z } from "zod";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";

let passed = 0;
const ok = (cond: boolean, label: string) => {
  if (!cond) throw new Error(`FAILED: ${label}`);
  passed++;
  console.log(`✓ ${label}`);
};

// 1. ProjectContextSchema is a valid Zod object
const ctx = ProjectContextSchema.parse({
  user_id: "u1", project_id: "p1", thread_id: "t1",
  workspace_path: "/tmp/ws", backend_path: "/tmp/ws/backend",
  frontend_path: "/tmp/ws/frontend", artifacts_path: "/tmp/ws/deverse_artifacts",
  project_type: "full_stack_app", stack_type: "bun_monorepo",
});
ok(ctx.user_id === "u1", "ProjectContextSchema parses user_id");
ok(ctx.project_type === "full_stack_app", "ProjectContextSchema defaults project_type");
ok(ctx.stack_type === "bun_monorepo", "ProjectContextSchema accepts stack_type");

// 2. resolvePath covers all cases
const makeCtx = (ws: string) => ProjectContextSchema.parse({
  user_id: "u", project_id: "p", thread_id: "t",
  workspace_path: ws, backend_path: ws + "/backend",
  frontend_path: ws + "/frontend", artifacts_path: ws + "/deverse_artifacts",
});
const ws = "/tmp/test-ws";
const c = makeCtx(ws);
ok(resolvePath(c, ".") === ws, "resolvePath('.') → workspace_path");
ok(resolvePath(c, "backend") === ws + "/backend", "resolvePath('backend')");
ok(resolvePath(c, "frontend") === ws + "/frontend", "resolvePath('frontend')");
ok(resolvePath(c, "deverse_artifacts") === ws + "/deverse_artifacts", "resolvePath('deverse_artifacts')");
ok(resolvePath(c, "backend/models.py") === ws + "/backend/models.py", "resolvePath('backend/file')");
ok(resolvePath(c, "artifacts/main-app/src") === ws + "/artifacts/main-app/src", "resolvePath('artifacts/…')");
ok(resolvePath(c, "Overview.md") === ws + "/deverse_artifacts/Overview.md", "resolvePath(other) → artifacts fallback");

// 3. isPathSafe
ok(isPathSafe(c, ws + "/some/file.ts"), "isPathSafe: path inside workspace");
ok(!isPathSafe(c, "/etc/passwd"), "isPathSafe: /etc/passwd is outside workspace");

// 4. AgentToolResult
const r1 = AgentToolResult.ok("hello", { x: 1 });
ok(r1.success && r1.toString() === "hello", "AgentToolResult.ok works");
const r2 = AgentToolResult.error("oops", "CODE");
ok(!r2.success && r2.toString() === "Error: oops", "AgentToolResult.error works");
const r3 = AgentToolResult.retry("try again");
ok(r3.status === ToolStatus.RETRY, "AgentToolResult.retry sets RETRY status");

// 5. atomicWrite (create + overwrite)
const tmpDir = mkdtempSync(path.join(os.tmpdir(), "deverse-test-"));
try {
  const fp = path.join(tmpDir, "sub", "test.md");
  atomicWrite(fp, "hello world");
  const { readFileSync } = await import("node:fs");
  ok(readFileSync(fp, "utf-8") === "hello world", "atomicWrite creates dirs and writes content");
  atomicWrite(fp, "updated");
  ok(readFileSync(fp, "utf-8") === "updated", "atomicWrite overwrites existing file");
} finally {
  rmSync(tmpDir, { recursive: true, force: true });
}

// 6. Middleware stack: orchestrator has PII + 5 layers total
const orchStack = buildMiddlewareStack("orchestrator", true);
ok(orchStack.length === 6, `orchestrator middleware has 6 layers (PII×2 + retry + callLimit + toolLimit + contextEdit), got ${orchStack.length}`);
const plannerStack = buildMiddlewareStack("planner", false);
ok(plannerStack.length === 4, `planner middleware has 4 layers (retry + callLimit + toolLimit + contextEdit), got ${plannerStack.length}`);
const backendStack = buildMiddlewareStack("backend");
ok(backendStack.length === 5, `backend middleware has 5 layers (+ bash limit), got ${backendStack.length}`);

// 7. Limits
const orchLimits = getAgentLimits("orchestrator");
ok(orchLimits.model_thread_limit === 100, "orchestrator model_thread_limit default 100");
ok(orchLimits.tool_run_limit === 50, "orchestrator tool_run_limit default 50");
const planLimits = getAgentLimits("planner");
ok(planLimits.model_run_limit === 25, "planner model_run_limit default 25");
ok(CONTEXT_SETTINGS["orchestrator"]!.trigger === 100_000, "orchestrator context trigger 100k");
ok(CONTEXT_SETTINGS["planner"]!.keep === 8, "planner context keep 8");

// 8. Tool counts
ok(FILESYSTEM_TOOLS.length === 9, `FILESYSTEM_TOOLS has 9 tools, got ${FILESYSTEM_TOOLS.length}`);
ok(TASK_TOOLS.length === 2, `TASK_TOOLS has 2 tools, got ${TASK_TOOLS.length}`);
ok(CODE_TOOLS.length === 1, `CODE_TOOLS has 1 tool (run_bash), got ${CODE_TOOLS.length}`);
ok(WORKSPACE_TOOLS.length === 2, `WORKSPACE_TOOLS has 2 tools, got ${WORKSPACE_TOOLS.length}`);
ok(PLANNER_CLARIFICATION_TOOLS.length === 1, `PLANNER_CLARIFICATION_TOOLS has 1 tool, got ${PLANNER_CLARIFICATION_TOOLS.length}`);
ok(ORCHESTRATOR_TOOLS.length === 16, `ORCHESTRATOR_TOOLS has 16 tools, got ${ORCHESTRATOR_TOOLS.length}`);

// 9. Tool names are correct
const orchToolNames = ORCHESTRATOR_TOOLS.map(t => (t as { name?: string }).name ?? "?");
ok(orchToolNames.includes("invoke_planning_agent"), "ORCHESTRATOR_TOOLS includes invoke_planning_agent");
ok(orchToolNames.includes("spawn_phase_executor"), "ORCHESTRATOR_TOOLS includes spawn_phase_executor");
ok(!orchToolNames.includes("concurrent_phase_executor"), "ORCHESTRATOR_TOOLS excludes concurrent_phase_executor (legacy django_nextjs only)");
ok(orchToolNames.includes("think"), "ORCHESTRATOR_TOOLS includes think");
ok(orchToolNames.includes("list_files"), "ORCHESTRATOR_TOOLS includes list_files");
ok(orchToolNames.includes("scaffold_artifact"), "ORCHESTRATOR_TOOLS includes scaffold_artifact");

// 10. think tool
const thinkResult = await (think as unknown as { invoke: (x: unknown) => Promise<string> }).invoke({ thought: "test" });
ok(typeof thinkResult === "string" && thinkResult.includes("Thought recorded"), "think tool returns expected string");

// 11. Legacy django_nextjs agents are NOT exported (bun_monorepo only)
const builders = await import("./graph/builders.js");
const builderExports = Object.keys(builders);
ok(builderExports.includes("createCoderAgent"), "builders exports createCoderAgent (the scaffolder)");
ok(!builderExports.includes("createBackendAgent"), "builders does NOT export createBackendAgent (legacy)");
ok(!builderExports.includes("createFrontendAgent"), "builders does NOT export createFrontendAgent (legacy)");
for (const b of ["createOrchestrator", "createPlannerAgent", "createWebBuilder", "createApiBuilder", "createDashboardBuilder", "createSlidesBuilder"]) {
  ok(builderExports.includes(b), `builders exports ${b}`);
}

console.log(`\n✓ all ${passed} agent-core phase-7 checks passed`);

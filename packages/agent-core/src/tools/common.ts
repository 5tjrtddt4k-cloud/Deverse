// Port of apps/agents/tools/common.py — think tool + shared tool type alias.
// ToolRuntime context is typed via the generic; tools declare ProjectContext as TContext.

import { tool } from "@langchain/core/tools";
import { z } from "zod";
import type { ToolRuntime } from "@langchain/core/tools";
import type { ProjectContext } from "../context.js";

// Re-export so all tool files use the same alias.
export type { ProjectContext };
export type AgentToolRuntime = ToolRuntime<unknown, ProjectContext>;

/**
 * think(thought) — Port of @tool def think(...) from tools/common.py.
 * Lets agents plan and reason before acting; always returns a confirmation string.
 */
export const think = tool(
  async (input: { thought: string }) => {
    void input; // consumed by LLM, not by tool machinery
    return "Thought recorded. Proceed with your plan.";
  },
  {
    name: "think",
    description:
      "Use this tool to plan your approach, reason through complex problems, and avoid mistakes. " +
      "Call it before starting a multi-step task, facing ambiguous requirements, or debugging.",
    schema: z.object({
      thought: z.string().describe(
        "Your detailed reasoning, plan, or analysis. Be specific.",
      ),
    }),
  },
);

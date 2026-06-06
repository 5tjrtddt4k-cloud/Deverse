// Port of apps/agents/tools/clarification.py (feat/bun-monorepo).
// Factory for per-agent ask_user tools that use LangGraph interrupt() for HITL.
// CRITICAL: interrupt() raises GraphBubbleUp — NEVER catch it; let it propagate.

import { tool } from "@langchain/core/tools";
import type { ClientTool } from "@langchain/core/tools";
import { interrupt } from "@langchain/langgraph";
import { z } from "zod";
import { AgentToolResult } from "../context.js";

/**
 * Factory matching Python's create_ask_user_tool(source_agent).
 * The source_agent tag is included in the interrupt payload so the SSE layer
 * can record which agent asked the question.
 */
export function createAskUserTool(sourceAgent: string): ClientTool {
  return tool(
    async ({
      question, option_a, option_b, option_c,
    }: {
      question: string; option_a: string; option_b: string; option_c: string;
    }) => {
      // interrupt() raises GraphBubbleUp when inside an agent with a checkpointer.
      // The orchestrator agent's .invoke() returns { __interrupt__: [...] }.
      // When .invoke(Command({resume: answer})) is called, this line resumes and
      // returns the user's answer.
      const response = interrupt({
        type: "clarification",
        source_agent: sourceAgent,
        question,
        options: [
          { key: "A", label: option_a },
          { key: "B", label: option_b },
          { key: "C", label: option_c },
          { key: "D", label: "Other", is_other: true },
        ],
      });

      // Only reaches here after resume
      return AgentToolResult.ok(String(response), { question }).toString();
    },
    {
      name: "ask_user",
      description:
        "Ask the user a clarifying question with predefined options A/B/C plus 'Other'. " +
        "The agent will pause until the user answers. Only the Planner should call this.",
      schema: z.object({
        question: z.string().describe("The question to ask (be clear and specific)"),
        option_a: z.string().describe("First option (most recommended)"),
        option_b: z.string().describe("Second option"),
        option_c: z.string().describe("Third option"),
      }),
    },
  );
}

// Pre-built per-agent tools (mirrors Python module-level exports)
export const askUserPlanner      = createAskUserTool("planner");
export const askUserBackend      = createAskUserTool("backend");
export const askUserFrontend     = createAskUserTool("frontend");
export const askUserOrchestrator = createAskUserTool("orchestrator");
export const askUser             = createAskUserTool("unknown");

export const CLARIFICATION_TOOLS          = [askUser];
export const PLANNER_CLARIFICATION_TOOLS  = [askUserPlanner];
export const BACKEND_CLARIFICATION_TOOLS  = [askUserBackend];
export const FRONTEND_CLARIFICATION_TOOLS = [askUserFrontend];

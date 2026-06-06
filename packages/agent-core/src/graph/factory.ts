// Port of apps/agents/utils/factory.py (feat/bun-monorepo).
// createDeverseAgent: model + system_prompt + contextSchema + checkpointer + middleware → createAgent.

import { createAgent } from "langchain";
import type { ClientTool } from "@langchain/core/tools";
import type { AnyAgentMiddleware } from "langchain";

import { getConfiguredModel } from "../config/model.js";
import { buildMiddlewareStack } from "../config/middleware.js";
import { getCheckpointer } from "../runtime/checkpointer.js";
import { ProjectContextSchema } from "../context.js";
import { resolvePrompt, type AgentType, type ProjectType } from "../prompt-resolver.js";

export interface CreateDeverseAgentOptions {
  agentType: string;
  tools: ClientTool[];
  projectType?: ProjectType;
  stackType?: string;
  includePiiProtection?: boolean;
}

/**
 * Create a DEVERSE agent with the standard configuration.
 * Matches Python's create_deverse_agent() exactly:
 *   1. getConfiguredModel(agentType)   — temperature from agent type (async in JS)
 *   2. resolvePrompt(agentType, ...)   — load system prompt with fallback
 *   3. buildMiddlewareStack(agentType) — all 5 middleware layers
 *   4. createAgent(model, tools, systemPrompt, contextSchema, checkpointer, middleware)
 *
 * NOTE: The `temperature` arg in each Python agent.py is a dead param
 * (factory ignores it; temperature comes from getConfiguredModel). Replicated faithfully.
 */
export async function createDeverseAgent(opts: CreateDeverseAgentOptions) {
  const { agentType, tools, projectType, stackType, includePiiProtection } = opts;

  const model = await getConfiguredModel(agentType);
  const systemPrompt = resolvePrompt(
    agentType as AgentType,
    projectType,
    stackType,
  );
  const middleware: AnyAgentMiddleware[] = buildMiddlewareStack(agentType, includePiiProtection);
  const checkpointer = getCheckpointer();

  return createAgent({
    model,
    tools,
    systemPrompt,
    contextSchema: ProjectContextSchema,
    checkpointer,
    middleware,
  });
}

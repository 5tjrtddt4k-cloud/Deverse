// Port of apps/agents/utils/model_config.py (feat/bun-monorepo).
// Uses initChatModel with primary + optional fallbacks.
// ⚠️ JS timeout unit is ms (Python was seconds — 300s → 300_000ms).

import { initChatModel } from "langchain/chat_models/universal";

const AGENT_MODEL = process.env.AGENT_MODEL ?? "google_genai:gemini-2.5-flash";

/** Temperature per agent_type (same logic as Python). */
function getTemperature(agentType: string): number {
  if (agentType === "optimizer") return 0.3;
  if (agentType === "planner") return 0.1;
  return 0;
}

/**
 * Get a configured chat model for the given agent type.
 * Applies .withFallbacks() when Anthropic or OpenAI keys are available.
 * Mirrors get_configured_model() exactly.
 *
 * ⚠️ JS initChatModel is async (Python's is sync) — this function is async.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function getConfiguredModel(agentType: string): Promise<any> {
  const temperature = getTemperature(agentType);

  const primaryModel = await initChatModel(AGENT_MODEL, {
    temperature,
    timeout: 300_000,
    maxRetries: 2,
  });

  const fallbacks = [];

  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  if (anthropicKey) {
    const anthropicModel = process.env.ANTHROPIC_MODEL_NAME ?? "anthropic:claude-3-5-sonnet-latest";
    try {
      fallbacks.push(await initChatModel(anthropicModel, { temperature, timeout: 300_000, maxRetries: 2 }));
    } catch { /* skip */ }
  }

  const openaiKey = process.env.OPENAI_API_KEY;
  if (openaiKey) {
    const openaiModel = process.env.OPENAI_MODEL_NAME ?? "openai:gpt-4o-mini";
    try {
      fallbacks.push(await initChatModel(openaiModel, { temperature, timeout: 300_000, maxRetries: 2 }));
    } catch { /* skip */ }
  }

  if (fallbacks.length > 0) {
    return primaryModel.withFallbacks(fallbacks);
  }
  return primaryModel;
}

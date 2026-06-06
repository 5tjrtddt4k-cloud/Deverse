// Port of apps/agents/utils/model_config.py (feat/bun-monorepo).
// Uses initChatModel with primary + optional fallbacks.
// ⚠️ JS timeout unit is ms (Python was seconds — 300s → 300_000ms).

import { initChatModel } from "langchain/chat_models/universal";

// Python→JS provider-name mismatch: init_chat_model (Python) uses underscore
// provider prefixes (google_genai / google_vertexai); the JS universal
// initChatModel registers them with hyphens (google-genai / google-vertexai).
// Normalize the provider segment of a "provider:model" id so the Python-style
// model strings (and AGENT_MODEL env values) resolve in JS.
const PROVIDER_ALIASES: Record<string, string> = {
  google_genai: "google-genai",
  google_vertexai: "google-vertexai",
};
function normalizeModelId(id: string): string {
  const i = id.indexOf(":");
  if (i === -1) return id;
  const provider = id.slice(0, i);
  return `${PROVIDER_ALIASES[provider] ?? provider}:${id.slice(i + 1)}`;
}

const AGENT_MODEL = normalizeModelId(process.env.AGENT_MODEL ?? "google_genai:gemini-2.5-flash");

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
    const anthropicModel = normalizeModelId(process.env.ANTHROPIC_MODEL_NAME ?? "anthropic:claude-3-5-sonnet-latest");
    try {
      fallbacks.push(await initChatModel(anthropicModel, { temperature, timeout: 300_000, maxRetries: 2 }));
    } catch { /* skip */ }
  }

  const openaiKey = process.env.OPENAI_API_KEY;
  if (openaiKey) {
    const openaiModel = normalizeModelId(process.env.OPENAI_MODEL_NAME ?? "openai:gpt-4o-mini");
    try {
      fallbacks.push(await initChatModel(openaiModel, { temperature, timeout: 300_000, maxRetries: 2 }));
    } catch { /* skip */ }
  }

  if (fallbacks.length > 0) {
    return primaryModel.withFallbacks(fallbacks);
  }
  return primaryModel;
}

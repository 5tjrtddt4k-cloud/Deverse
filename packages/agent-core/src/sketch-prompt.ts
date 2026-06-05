import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Port of the sketch-interpreter system prompt in apps/agents/views.py
// (feat/bun-monorepo). A vision LLM turns an uploaded sketch/wireframe into a
// structured, actionable build prompt. The prompt content lives here; the
// endpoint that encodes the image and invokes the model is Phase 8.

const PROMPTS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "prompts");
const BASE = readFileSync(path.join(PROMPTS_DIR, "sketch_interpreter.md"), "utf-8");

/**
 * Returns the system prompt for the sketch/wireframe interpreter LLM call.
 *
 * Mirrors the Django view: when the user supplies extra context, it is
 * appended as an "Additional context from the user:" line.
 */
export function getSketchInterpreterSystemPrompt(context = ""): string {
  if (context) {
    return `${BASE}\n\nAdditional context from the user: ${context}`;
  }
  return BASE;
}

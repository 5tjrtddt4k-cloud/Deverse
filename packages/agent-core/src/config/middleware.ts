// Port of apps/agents/utils/middleware_config.py (feat/bun-monorepo).
// Builds the standard 5-middleware stack for a given agent type.
//
// ⚠️ Parity notes (confirmed from installed types):
//   - modelRetryMiddleware: initialDelayMs (JS) = initial_delay * 1000 (Python)
//   - ClearToolUsesEdit: new API uses trigger:{tokens:N} + keep:{messages:N}
//     (triggerTokens/keepMessages are deprecated but still accepted)
//   - piiMiddleware: positional first arg = type string; detector option accepts regex string
//   - toolCallLimitMiddleware exitBehavior: "continue"|"error"|"end"
//     (Python had "error"; modelCallLimitMiddleware Python had "end")

import {
  modelRetryMiddleware,
  modelCallLimitMiddleware,
  toolCallLimitMiddleware,
  contextEditingMiddleware,
  piiMiddleware,
  ClearToolUsesEdit,
  type AnyAgentMiddleware,
} from "langchain";
import { getAgentLimits, CONTEXT_SETTINGS } from "./limits.js";

export function buildMiddlewareStack(
  agentType: string,
  includePiiProtection?: boolean,
): AnyAgentMiddleware[] {
  const limits = getAgentLimits(agentType);
  const stack: AnyAgentMiddleware[] = [];

  // 1. PII protection (orchestrator entry point only)
  const pii = includePiiProtection ?? (agentType === "orchestrator");
  if (pii) {
    stack.push(piiMiddleware("email", { strategy: "redact", applyToInput: true }));
    stack.push(
      piiMiddleware("api_key", {
        // matches Python regex for common API key formats
        detector: "sk-[a-zA-Z0-9]{32,}|AKIA[A-Z0-9]{16}|ghp_[a-zA-Z0-9]{36}|AIza[a-zA-Z0-9]{35}",
        strategy: "redact",
        applyToInput: true,
      }),
    );
  }

  // 2. Retry on transient failures
  stack.push(
    modelRetryMiddleware({
      maxRetries: 3,
      backoffFactor: 2.0,
      initialDelayMs: 1_000, // Python initial_delay=1.0s → JS 1000ms
    }),
  );

  // 3. Model call limit
  stack.push(
    modelCallLimitMiddleware({
      threadLimit: limits.model_thread_limit,
      runLimit: limits.model_run_limit,
      exitBehavior: "end",
    }),
  );

  // 4. Tool call limit (all tools)
  stack.push(
    toolCallLimitMiddleware({
      threadLimit: limits.tool_thread_limit,
      runLimit: limits.tool_run_limit,
      exitBehavior: "error",
    }),
  );

  // 5. Context editing — trim old tool outputs
  const ctx = CONTEXT_SETTINGS[agentType] ?? { trigger: 80_000, keep: 5 };
  stack.push(
    contextEditingMiddleware({
      edits: [
        new ClearToolUsesEdit({
          trigger: { tokens: ctx.trigger },
          keep: { messages: ctx.keep },
          clearToolInputs: false,
          placeholder: "[output cleared to save context]",
        }),
      ],
    }),
  );

  // 6. Bash limit (backend/frontend only)
  if (limits.bash_thread_limit !== undefined) {
    stack.push(
      toolCallLimitMiddleware({
        toolName: "run_bash",
        threadLimit: limits.bash_thread_limit,
        exitBehavior: "error",
      }),
    );
  }

  return stack;
}

// Port of AGENT_LIMITS from config/settings/base.py (feat/bun-monorepo).
// All limits are env-overridable.

function intEnv(key: string, def: number): number {
  const v = process.env[key];
  return v ? parseInt(v, 10) : def;
}

export interface AgentLimits {
  model_thread_limit: number;
  model_run_limit: number;
  tool_thread_limit: number;
  tool_run_limit: number;
  bash_thread_limit?: number;
}

export const AGENT_LIMITS: Record<string, AgentLimits> = {
  orchestrator: {
    model_thread_limit: intEnv("ORCH_MODEL_THREAD_LIMIT", 100),
    model_run_limit:    intEnv("ORCH_MODEL_RUN_LIMIT",    50),
    tool_thread_limit:  intEnv("ORCH_TOOL_THREAD_LIMIT",  200),
    tool_run_limit:     intEnv("ORCH_TOOL_RUN_LIMIT",     50),
  },
  planner: {
    model_thread_limit: intEnv("PLAN_MODEL_THREAD_LIMIT", 50),
    model_run_limit:    intEnv("PLAN_MODEL_RUN_LIMIT",    25),
    tool_thread_limit:  intEnv("PLAN_TOOL_THREAD_LIMIT",  200),
    tool_run_limit:     intEnv("PLAN_TOOL_RUN_LIMIT",     50),
  },
  backend: {
    model_thread_limit: intEnv("BACK_MODEL_THREAD_LIMIT", 200),
    model_run_limit:    intEnv("BACK_MODEL_RUN_LIMIT",    200),
    tool_thread_limit:  intEnv("BACK_TOOL_THREAD_LIMIT",  500),
    tool_run_limit:     intEnv("BACK_TOOL_RUN_LIMIT",     200),
    bash_thread_limit:  intEnv("BACK_BASH_THREAD_LIMIT",  100),
  },
  frontend: {
    model_thread_limit: intEnv("FRONT_MODEL_THREAD_LIMIT", 200),
    model_run_limit:    intEnv("FRONT_MODEL_RUN_LIMIT",    200),
    tool_thread_limit:  intEnv("FRONT_TOOL_THREAD_LIMIT",  500),
    tool_run_limit:     intEnv("FRONT_TOOL_RUN_LIMIT",     200),
    bash_thread_limit:  intEnv("FRONT_BASH_THREAD_LIMIT",  100),
  },
};

export const CONTEXT_SETTINGS: Record<string, { trigger: number; keep: number }> = {
  orchestrator: { trigger: 100_000, keep: 10 },
  planner:      { trigger:  80_000, keep:  8 },
  backend:      { trigger:  60_000, keep:  5 },
  frontend:     { trigger:  60_000, keep:  5 },
};

export function getAgentLimits(agentType: string): AgentLimits {
  return AGENT_LIMITS[agentType] ?? AGENT_LIMITS["orchestrator"]!;
}

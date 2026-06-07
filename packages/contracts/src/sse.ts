import { z } from "zod";

// SSE event payloads — the shared type the api emits and the web consumes.
// Source of truth for apps/api/src/agents/* + agent-core publish_fn events and
// the apps/web useAgentSSE/ChatStore consumers. Not runtime-validated on the SSE
// hot path; these pin the TYPE so both sides stay in sync.
//
// agent_type is a free string: bun_monorepo agents are orchestrator/planner/
// coder/web_builder/api_builder/dashboard_builder/slides_builder (+ legacy
// backend/frontend), so a narrow union would be wrong.

// Free string (see note above) — kept as a named type for readability.
export const AgentType = z.string();
export type AgentType = z.infer<typeof AgentType>;

export const Audience = z.enum(["user", "orchestrator"]);
export type Audience = z.infer<typeof Audience>;

export const ActivityStatus = z.enum(["running", "complete", "failed", "error"]);
export type ActivityStatus = z.infer<typeof ActivityStatus>;

// ── connection ────────────────────────────────────────────────────────────────
export const ConnectedEventData = z.object({ message: z.string(), rate_limit: z.number().optional() });
export type ConnectedEventData = z.infer<typeof ConnectedEventData>;

export const HeartbeatEventData = z.object({ timestamp: z.number(), events_sent: z.number().optional() });
export type HeartbeatEventData = z.infer<typeof HeartbeatEventData>;

// ── tool activity ─────────────────────────────────────────────────────────────
export const ActivityEventData = z.object({
  id: z.string(),
  tool: z.string(),
  type: z.string(),
  icon: z.string(),
  label: z.string(),
  title: z.string().optional(),
  status: ActivityStatus,
  output_preview: z.string().nullable().optional(),
  error: z.string().optional(),
  agent_type: z.string(),
  phase_name: z.string().optional(),
  phase_title: z.string().optional(),
  is_retry: z.boolean().optional(),
  retry_attempt: z.number().optional(),
  try_reason: z.string().nullable().optional(),
  project_id: z.string().optional(),
  thread_id: z.string().optional(),
  run_id: z.string().nullable().optional(),
  timestamp: z.number().optional(),
});
export type ActivityEventData = z.infer<typeof ActivityEventData>;

// ── agent / phase lifecycle ───────────────────────────────────────────────────
export const AgentStartEventData = z.object({
  phase_name: z.string(),
  phase_number: z.number().optional(),
  agent_type: z.string(),
  task_ids: z.array(z.string()).optional(),
  display_title: z.string().optional(),
  source_thread: z.string().optional(),
  run_id: z.string().nullable().optional(),
});
export type AgentStartEventData = z.infer<typeof AgentStartEventData>;

export const AgentCompleteEventData = z.object({
  phase_name: z.string(),
  agent_type: z.string(),
  status: z.string(),
  result: z.string().optional(),
  source_thread: z.string().optional(),
});
export type AgentCompleteEventData = z.infer<typeof AgentCompleteEventData>;

export const AgentContextEventData = z.object({
  agent_type: z.string(),
  project_id: z.string().optional(),
  source_thread: z.string().optional(),
});
export type AgentContextEventData = z.infer<typeof AgentContextEventData>;

export const PhaseStartEventData = z.object({
  task_id: z.string(),
  phase_title: z.string(),
  timestamp: z.number().optional(),
});
export type PhaseStartEventData = z.infer<typeof PhaseStartEventData>;

export const PhaseCompleteEventData = PhaseStartEventData;
export type PhaseCompleteEventData = z.infer<typeof PhaseCompleteEventData>;

// ── assistant messages / tokens ───────────────────────────────────────────────
export const AIMessageEventData = z.object({
  content: z.string(),
  agent_type: z.string(),
  audience: Audience,
  message_type: z.enum(["status", "thinking", "response"]).optional(),
  message_id: z.string().optional(),
  project_id: z.string().optional(),
  thread_id: z.string().optional(),
  timestamp: z.number().optional(),
});
export type AIMessageEventData = z.infer<typeof AIMessageEventData>;

export const AITokenEventData = z.object({
  message_id: z.string(),
  token: z.string(),
  agent_type: z.string(),
  project_id: z.string().optional(),
  thread_id: z.string().optional(),
});
export type AITokenEventData = z.infer<typeof AITokenEventData>;

export const AITokenEndEventData = z.object({
  message_id: z.string(),
  agent_type: z.string(),
  project_id: z.string().optional(),
  thread_id: z.string().optional(),
});
export type AITokenEndEventData = z.infer<typeof AITokenEndEventData>;

export const AIThinkingEndEventData = AITokenEndEventData;
export type AIThinkingEndEventData = z.infer<typeof AIThinkingEndEventData>;

export const ThoughtEventData = z.object({
  thought: z.string(),
  thread_id: z.string().optional(),
});
export type ThoughtEventData = z.infer<typeof ThoughtEventData>;

export const TokenBudgetWarningData = z.object({
  budget: z.object({
    model: z.string(),
    total_tokens: z.number(),
    budget_percentage: z.number(),
    cost_usd: z.number(),
    by_agent: z.record(z.string(), z.object({ input: z.number(), output: z.number() })),
  }),
  warning: z.string().optional(),
});
export type TokenBudgetWarningData = z.infer<typeof TokenBudgetWarningData>;

export const UserMessageEventData = z.object({
  content: z.string(),
  project_id: z.string().optional(),
  thread_id: z.string().optional(),
  attachments: z.array(z.record(z.string(), z.unknown())).optional(),
});
export type UserMessageEventData = z.infer<typeof UserMessageEventData>;

// ── HITL clarification ────────────────────────────────────────────────────────
export const ClarificationOption = z.object({
  key: z.string(),
  label: z.string(),
  is_other: z.boolean().optional(),
});
export type ClarificationOption = z.infer<typeof ClarificationOption>;

export const ClarificationEventData = z.object({
  thread_id: z.string(), // always emitted by the run manager
  project_id: z.string().optional(),
  source_agent: z.string(),
  question: z.string(),
  options: z.array(ClarificationOption).nullable().optional(),
});
export type ClarificationEventData = z.infer<typeof ClarificationEventData>;

// ── status / error / billing / loop ───────────────────────────────────────────
export const StatusEventData = z.object({
  status: z.enum(["idle", "working", "error"]),
  message: z.string().optional(),
  agent_type: z.string().optional(),
  project_id: z.string().optional(),
  thread_id: z.string().optional(),
});
export type StatusEventData = z.infer<typeof StatusEventData>;

export const ErrorEventData = z.object({
  error: z.string(),
  error_code: z.string().optional(),
  project_id: z.string().optional(),
  thread_id: z.string().optional(),
});
export type ErrorEventData = z.infer<typeof ErrorEventData>;

export const CreditExhaustedEventData = z.object({
  project_id: z.string().optional(),
  thread_id: z.string().optional(),
  message: z.string(),
});
export type CreditExhaustedEventData = z.infer<typeof CreditExhaustedEventData>;

export const LoopDetectedEventData = z.object({
  tool: z.string(),
  repeat_count: z.number(),
  args_hash: z.string().optional(),
  thread_id: z.string().optional(),
});
export type LoopDetectedEventData = z.infer<typeof LoopDetectedEventData>;

export const TokenUsageEventData = z.object({
  input_tokens: z.number(),
  output_tokens: z.number(),
  total_tokens: z.number(),
  cache_read_tokens: z.number().optional(),
  reasoning_tokens: z.number().optional(),
  model: z.string().optional(),
  agent: z.string().optional(),
  project_id: z.string().optional(),
  thread_id: z.string().optional(),
});
export type TokenUsageEventData = z.infer<typeof TokenUsageEventData>;

// ── canvas / version control ──────────────────────────────────────────────────
export const CanvasFrameAddedEventData = z.object({
  artifact_id: z.string(),
  artifact_url: z.string(),
  name: z.string(),
});
export type CanvasFrameAddedEventData = z.infer<typeof CanvasFrameAddedEventData>;

export const NewCommitEventData = z.object({ repo: z.string(), message: z.string() });
export type NewCommitEventData = z.infer<typeof NewCommitEventData>;

export const PushCompleteEventData = z.object({ repo: z.string() });
export type PushCompleteEventData = z.infer<typeof PushCompleteEventData>;

export const PushFailedEventData = z.object({ repo: z.string(), error: z.string() });
export type PushFailedEventData = z.infer<typeof PushFailedEventData>;

export const UserPushCompleteEventData = z.object({
  repo_full_name: z.string(),
  status: z.string().optional(),
  agent_type: z.string().optional(),
});
export type UserPushCompleteEventData = z.infer<typeof UserPushCompleteEventData>;

export const UserPushFailedEventData = z.object({
  error: z.string(),
  agent_type: z.string().optional(),
});
export type UserPushFailedEventData = z.infer<typeof UserPushFailedEventData>;

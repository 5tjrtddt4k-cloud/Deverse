import { z } from "zod";
import { ClarificationOption } from "./sse";

// Chat/agent persistence wire shapes — what apps/api/src/agents/routes.ts returns
// (chat-history + agent status). The web's view models (streaming flags, client
// UUIDs) layer on top of these in apps/web/src/types/chat.ts.

export const ChatMessageAttachment = z.object({
  id: z.string().optional(),
  filename: z.string(),
  mime_type: z.string().optional(),
  file_size: z.number().optional(),
  url: z.string().optional(),
});
export type ChatMessageAttachment = z.infer<typeof ChatMessageAttachment>;

// A persisted chat row (DB id is an integer auto-PK).
export const ChatMessageRecord = z.object({
  id: z.number(),
  project_id: z.string(),
  sender: z.enum(["user", "agent"]),
  content: z.string(),
  created_at: z.string().optional(),
  attachments: z.array(ChatMessageAttachment).optional(),
});
export type ChatMessageRecord = z.infer<typeof ChatMessageRecord>;

// A persisted agent_activities row, with the tool/timestamp aliases the route adds.
export const AgentActivityRecord = z.object({
  id: z.string(),
  project_id: z.string(),
  agent_type: z.string().nullable().optional(),
  phase_name: z.string(),
  phase_title: z.string(),
  thread_id: z.string(),
  activity_type: z.string(),
  label: z.string(),
  title: z.string(),
  result: z.string().nullable().optional(),
  status: z.string(),
  is_retry_group: z.boolean(),
  retry_details: z.array(z.unknown()),
  run_id: z.string().nullable().optional(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
  tool: z.string().optional(),
  timestamp: z.string().nullable().optional(),
});
export type AgentActivityRecord = z.infer<typeof AgentActivityRecord>;

export const ClarificationRecord = z.object({
  id: z.number(),
  project_id: z.string(),
  phase_name: z.string(),
  phase_title: z.string(),
  thread_id: z.string(),
  question: z.string(),
  options: z.array(ClarificationOption),
  user_answer: z.string().nullable().optional(),
  status: z.string(),
  created_at: z.string().optional(),
  answered_at: z.string().nullable().optional(),
});
export type ClarificationRecord = z.infer<typeof ClarificationRecord>;

export const ChatHistoryTokenUsage = z.object({
  total_input: z.number(),
  total_output: z.number(),
  total_cache_read: z.number(),
  total_reasoning: z.number(),
});
export type ChatHistoryTokenUsage = z.infer<typeof ChatHistoryTokenUsage>;

export const ChatHistory = z.object({
  activities: z.array(AgentActivityRecord),
  messages: z.array(ChatMessageRecord),
  clarifications: z.array(ClarificationRecord),
  token_usage: ChatHistoryTokenUsage,
});
export type ChatHistory = z.infer<typeof ChatHistory>;

export const AgentStatus = z.object({
  project_id: z.string(),
  paused: z.boolean(),
  paused_reason: z.string().nullable(),
  status: z.string(),
});
export type AgentStatus = z.infer<typeof AgentStatus>;

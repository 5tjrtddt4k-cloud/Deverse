import {
  sqliteTable,
  text,
  integer,
  index,
} from "drizzle-orm/sqlite-core";
import { uuidPk, createdAt, updatedAt } from "./_shared";
import { projects } from "./projects";

// apps/agents/models.py — managed persistence models only.
//
// NOTE: LangGraphCheckpoint / LangGraphCheckpointBlob / LangGraphCheckpointWrite
// are `managed = False` in Django (tables `checkpoints`, `checkpoint_blobs_view`,
// `checkpoint_writes_view`). They are owned by the LangGraph checkpointer, not by
// migrations, so they are intentionally NOT defined here.

// AgentActivity — db_table = 'agent_activities', ordering ['created_at'].
export const agentActivities = sqliteTable(
  "agent_activities",
  {
    id: uuidPk(),
    project_id: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    agent_type: text("agent_type"), // null=True (legacy data)
    phase_name: text("phase_name").notNull(),
    phase_title: text("phase_title").notNull(),
    thread_id: text("thread_id").notNull(),
    activity_type: text("activity_type").notNull(),
    label: text("label").notNull(),
    title: text("title").notNull(),
    result: text("result"),
    status: text("status").notNull().default("started"),
    is_retry_group: integer("is_retry_group", { mode: "boolean" })
      .notNull()
      .default(false),
    retry_details: text("retry_details", { mode: "json" })
      .notNull()
      .$defaultFn(() => []),
    run_id: text("run_id"), // db_index
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [
    index("agent_activities_project_thread_idx").on(t.project_id, t.thread_id),
    index("agent_activities_created_idx").on(t.created_at),
    index("agent_activities_run_id_idx").on(t.run_id),
  ],
);

// ClarificationRequest — db_table = 'clarification_requests', ordering ['created_at'].
// No explicit id field → Django BigAutoField (integer PK).
export const clarificationRequests = sqliteTable("clarification_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  project_id: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  phase_name: text("phase_name").notNull(),
  phase_title: text("phase_title").notNull(),
  thread_id: text("thread_id").notNull(),
  question: text("question").notNull(),
  options: text("options", { mode: "json" })
    .notNull()
    .$defaultFn(() => []),
  user_answer: text("user_answer"),
  status: text("status").notNull().default("pending"),
  created_at: createdAt(),
  answered_at: text("answered_at"),
});

// ChatMessage — db_table = 'chat_messages', ordering ['created_at'].
// No explicit id field → Django BigAutoField (integer PK).
export const chatMessages = sqliteTable("chat_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  project_id: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  sender: text("sender").notNull(),
  content: text("content").notNull(),
  created_at: createdAt(),
});

// ChatMessageAttachment — db_table = 'chat_message_attachments', ordering ['created_at'].
export const chatMessageAttachments = sqliteTable(
  "chat_message_attachments",
  {
    id: uuidPk(),
    message_id: integer("message_id")
      .notNull()
      .references(() => chatMessages.id, { onDelete: "cascade" }),
    filename: text("filename").notNull(),
    file_path: text("file_path").notNull(),
    mime_type: text("mime_type").notNull(),
    file_size: integer("file_size").notNull(),
    created_at: createdAt(),
  },
);

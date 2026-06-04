import {
  sqliteTable,
  text,
  integer,
  index,
} from "drizzle-orm/sqlite-core";
import { uuidPk, createdAt, updatedAt } from "./_shared";
import { users } from "./users";
import { projects } from "./projects";

// apps/billing/models.py
// No db_table set on these — Django default names: billing_<model>.
// DecimalField is stored as text to preserve exact precision (money / API cost).

// Plan — billing_plan.
export const billingPlan = sqliteTable("billing_plan", {
  id: uuidPk(),
  name: text("name", { enum: ["free", "pro", "business"] })
    .notNull()
    .unique(),
  display_name: text("display_name").notNull(),
  price_monthly: text("price_monthly").notNull(), // Decimal(8,2)
  ai_budget_usd: text("ai_budget_usd").notNull(), // Decimal(8,4) — HIDDEN cost cap
  max_projects: integer("max_projects").notNull().default(3),
  container_idle_timeout_minutes: integer("container_idle_timeout_minutes")
    .notNull()
    .default(30),
  is_active: integer("is_active", { mode: "boolean" }).notNull().default(true),
  created_at: createdAt(),
  updated_at: updatedAt(),
});

// UserBilling — billing_userbilling. OneToOne with User.
export const billingUserBilling = sqliteTable(
  "billing_userbilling",
  {
    id: uuidPk(),
    user_id: text("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    plan_id: text("plan_id")
      .notNull()
      .references(() => billingPlan.id, { onDelete: "restrict" }), // PROTECT
    ai_balance_usd: text("ai_balance_usd").notNull().default("0"), // Decimal(10,6)
    billing_cycle_start: text("billing_cycle_start").notNull(), // DateField
    billing_cycle_end: text("billing_cycle_end").notNull(),
    total_spent_usd: text("total_spent_usd").notNull().default("0"), // Decimal(10,6)
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [index("billing_userbilling_user_idx").on(t.user_id)],
);

// TokenUsageRecord — billing_tokenusagerecord. Immutable ledger.
export const billingTokenUsageRecord = sqliteTable(
  "billing_tokenusagerecord",
  {
    id: uuidPk(),
    user_id: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    project_id: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    agent_type: text("agent_type").notNull(),
    model_name: text("model_name").notNull(),
    input_tokens: integer("input_tokens").notNull().default(0),
    output_tokens: integer("output_tokens").notNull().default(0),
    cache_read_tokens: integer("cache_read_tokens").notNull().default(0),
    reasoning_tokens: integer("reasoning_tokens").notNull().default(0),
    cost_usd: text("cost_usd").notNull(), // Decimal(10,8)
    thread_id: text("thread_id").notNull(),
    created_at: createdAt(),
  },
  (t) => [
    index("billing_tokenusagerecord_thread_idx").on(t.thread_id),
    index("billing_tokenusagerecord_user_created_idx").on(
      t.user_id,
      t.created_at,
    ),
    index("billing_tokenusagerecord_project_created_idx").on(
      t.project_id,
      t.created_at,
    ),
  ],
);

// PausedSession — billing_pausedsession.
export const billingPausedSession = sqliteTable(
  "billing_pausedsession",
  {
    id: uuidPk(),
    user_id: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    project_id: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    thread_id: text("thread_id").notNull(),
    agent_type: text("agent_type").notNull(),
    pause_reason: text("pause_reason", {
      enum: ["credit_exhausted", "manual"],
    }).notNull(),
    checkpoint_id: text("checkpoint_id").notNull().default(""),
    paused_at: createdAt("paused_at"), // auto_now_add
    resumed_at: text("resumed_at"),
  },
  (t) => [
    index("billing_pausedsession_thread_idx").on(t.thread_id),
    index("billing_pausedsession_user_resumed_idx").on(
      t.user_id,
      t.resumed_at,
    ),
  ],
);

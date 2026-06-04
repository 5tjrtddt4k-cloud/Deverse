import {
  sqliteTable,
  text,
  integer,
  index,
} from "drizzle-orm/sqlite-core";
import { createdAt } from "./_shared";
import { users } from "./users";

// apps/audit/models.py — AuditLog. db_table = 'audit_logs', ordering ['-timestamp'].
// No explicit id field → Django BigAutoField (integer PK).
export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    timestamp: createdAt("timestamp"), // auto_now_add, db_index
    event_type: text("event_type", {
      enum: [
        "auth.login",
        "auth.logout",
        "auth.failed",
        "auth.password_change",
        "auth.token_generated",
        "access.granted",
        "access.denied",
        "data.create",
        "data.update",
        "data.delete",
        "admin.action",
        "security.alert",
        "security.rate_limited",
      ],
    }).notNull(),
    // on_delete=SET_NULL — keep the log row when the user is deleted.
    user_id: text("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    user_email: text("user_email"),
    action: text("action").notNull(),
    resource_type: text("resource_type"),
    resource_id: text("resource_id"),
    ip_address: text("ip_address"),
    user_agent: text("user_agent"),
    changes: text("changes", { mode: "json" }),
    success: integer("success", { mode: "boolean" }).notNull().default(true),
    error_message: text("error_message"),
  },
  (t) => [
    index("audit_logs_timestamp_idx").on(t.timestamp),
    index("audit_logs_event_type_idx").on(t.event_type),
    index("audit_logs_timestamp_event_idx").on(t.timestamp, t.event_type),
    index("audit_logs_user_timestamp_idx").on(t.user_id, t.timestamp),
    index("audit_logs_resource_idx").on(t.resource_type, t.resource_id),
  ],
);

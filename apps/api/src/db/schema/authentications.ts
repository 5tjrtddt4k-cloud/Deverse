import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { createdAt } from "./_shared";
import { users } from "./users";

// apps/authentications/models.py — EmailVerificationToken.
// No db_table set, so Django's default applies: authentications_emailverificationtoken.
// No explicit id field → Django BigAutoField (integer PK).
export const emailVerificationTokens = sqliteTable(
  "authentications_emailverificationtoken",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    user_id: text("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    created_at: createdAt(),
    expires_at: text("expires_at").notNull(),
    verified_at: text("verified_at"),
  },
);

import {
  sqliteTable,
  text,
  integer,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { uuidPk, createdAt, updatedAt } from "./_shared";
import { authGroup, authPermission } from "./auth";

// apps/users/models.py — custom User (AbstractBaseUser + PermissionsMixin).
// db_table = 'users'. USERNAME_FIELD = 'email'.
export const users = sqliteTable("users", {
  id: uuidPk(),

  // From AbstractBaseUser.
  password: text("password").notNull(),
  last_login: text("last_login"),

  // From PermissionsMixin.
  is_superuser: integer("is_superuser", { mode: "boolean" })
    .notNull()
    .default(false),

  email: text("email").notNull().unique(),
  full_name: text("full_name").notNull(),
  auth_provider: text("auth_provider", {
    enum: ["email", "google", "github"],
  })
    .notNull()
    .default("email"),
  auth_provider_id: text("auth_provider_id").notNull().default(""),
  avatar_url: text("avatar_url"),
  preferences: text("preferences", { mode: "json" })
    .notNull()
    .$defaultFn(() => ({})),
  created_at: createdAt(),
  updated_at: updatedAt(),
  is_active: integer("is_active", { mode: "boolean" }).notNull().default(true),
  is_staff: integer("is_staff", { mode: "boolean" }).notNull().default(false),
});

// User.groups M2M — Django auto table users_user_groups.
export const usersUserGroups = sqliteTable(
  "users_user_groups",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    user_id: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    group_id: integer("group_id")
      .notNull()
      .references(() => authGroup.id, { onDelete: "cascade" }),
  },
  (t) => [
    uniqueIndex("users_user_groups_user_group_uniq").on(t.user_id, t.group_id),
  ],
);

// User.user_permissions M2M — Django auto table users_user_user_permissions.
export const usersUserUserPermissions = sqliteTable(
  "users_user_user_permissions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    user_id: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    permission_id: integer("permission_id")
      .notNull()
      .references(() => authPermission.id, { onDelete: "cascade" }),
  },
  (t) => [
    uniqueIndex("users_user_user_permissions_user_permission_uniq").on(
      t.user_id,
      t.permission_id,
    ),
  ],
);

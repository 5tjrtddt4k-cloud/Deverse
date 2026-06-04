import {
  sqliteTable,
  text,
  integer,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

// Django's auth framework tables. The custom User model (PermissionsMixin)
// keeps the groups / user_permissions M2M relations, which reference these.
// Replicated here so those join-table FKs are valid (full Django parity).

// django.contrib.contenttypes ContentType.
export const djangoContentType = sqliteTable(
  "django_content_type",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    app_label: text("app_label").notNull(),
    model: text("model").notNull(),
  },
  (t) => [
    uniqueIndex("django_content_type_app_label_model_uniq").on(
      t.app_label,
      t.model,
    ),
  ],
);

// auth.Group
export const authGroup = sqliteTable("auth_group", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
});

// auth.Permission
export const authPermission = sqliteTable(
  "auth_permission",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    content_type_id: integer("content_type_id")
      .notNull()
      .references(() => djangoContentType.id, { onDelete: "cascade" }),
    codename: text("codename").notNull(),
  },
  (t) => [
    uniqueIndex("auth_permission_content_type_codename_uniq").on(
      t.content_type_id,
      t.codename,
    ),
  ],
);

// auth.Group.permissions M2M
export const authGroupPermissions = sqliteTable(
  "auth_group_permissions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    group_id: integer("group_id")
      .notNull()
      .references(() => authGroup.id, { onDelete: "cascade" }),
    permission_id: integer("permission_id")
      .notNull()
      .references(() => authPermission.id, { onDelete: "cascade" }),
  },
  (t) => [
    uniqueIndex("auth_group_permissions_group_permission_uniq").on(
      t.group_id,
      t.permission_id,
    ),
  ],
);

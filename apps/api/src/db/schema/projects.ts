import {
  sqliteTable,
  text,
  integer,
  real,
  index,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { uuidPk, createdAt, updatedAt } from "./_shared";
import { users } from "./users";

// apps/projects/models.py

// PortAllocation — db_table = 'port_allocations'.
export const portAllocations = sqliteTable(
  "port_allocations",
  {
    id: uuidPk(),
    port: integer("port").notNull(),
    port_type: text("port_type", { enum: ["backend", "frontend"] }).notNull(),
    project_id: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    allocated_at: createdAt("allocated_at"), // auto_now_add
  },
  (t) => [
    index("port_allocations_port_idx").on(t.port),
    uniqueIndex("unique_port_per_type").on(t.port, t.port_type),
  ],
);

// Project — db_table = 'projects', ordering ['-created_at'].
export const projects = sqliteTable("projects", {
  id: uuidPk(),
  user_id: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),

  project_type: text("project_type", {
    enum: ["full_stack_app", "frontend_only", "data_visualizer", "slides"],
  }).notNull(),

  theme_id: text("theme_id").notNull().default(""),
  theme_config: text("theme_config", { mode: "json" })
    .notNull()
    .$defaultFn(() => ({})),

  // null=True, blank=True, default 'django_nextjs'. bun_monorepo is the
  // artifact-based stack (workspace runtime, Phase 5).
  stack_type: text("stack_type", {
    enum: ["django_nextjs", "bun_monorepo"],
  }).default("django_nextjs"),

  // Data project fields (FileField stored as path string).
  data_source_file: text("data_source_file"),
  data_source_url: text("data_source_url"),
  data_schema_cache: text("data_schema_cache", { mode: "json" }),

  name: text("name").notNull(),
  description: text("description").notNull(),
  repo_url: text("repo_url").notNull().default(""),

  status: text("status", {
    enum: [
      "pending",
      "cloning_repos",
      "creating_containers",
      "installing_dependencies",
      "starting_services",
      "ready",
      "failed",
      "stopped",
    ],
  })
    .notNull()
    .default("pending"),

  progress: integer("progress").notNull().default(0),
  current_step: text("current_step").notNull().default(""),
  error_message: text("error_message").notNull().default(""),

  agent_paused: integer("agent_paused", { mode: "boolean" })
    .notNull()
    .default(false),
  // choices: user_left | user_manual | credits_exhausted | error | server_restart
  // blank=True with no default → '' stored.
  paused_reason: text("paused_reason").notNull().default(""),

  pod_name: text("pod_name").notNull().default(""),
  backend_container_name: text("backend_container_name").notNull().default(""),
  frontend_container_name: text("frontend_container_name")
    .notNull()
    .default(""),

  backend_port: integer("backend_port"),
  frontend_port: integer("frontend_port").notNull(),

  aws_instance_id: text("aws_instance_id").notNull().default(""),

  last_activity: createdAt("last_activity"), // auto_now_add

  github_backend_repo_url: text("github_backend_repo_url"),
  github_frontend_repo_url: text("github_frontend_repo_url"),
  github_backend_repo_name: text("github_backend_repo_name"),
  github_frontend_repo_name: text("github_frontend_repo_name"),
  github_auto_push: integer("github_auto_push", { mode: "boolean" })
    .notNull()
    .default(true),

  created_at: createdAt(),
  updated_at: updatedAt(),
});

// ProjectEnvVar — db_table = 'project_env_vars', ordering ['key'].
export const projectEnvVars = sqliteTable(
  "project_env_vars",
  {
    id: uuidPk(),
    project_id: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    target: text("target", {
      enum: ["backend", "frontend", "shared"],
    }).notNull(),
    key: text("key").notNull(),
    encrypted_value: text("encrypted_value").notNull(),
    is_system: integer("is_system", { mode: "boolean" })
      .notNull()
      .default(false),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [
    uniqueIndex("unique_project_target_key").on(
      t.project_id,
      t.target,
      t.key,
    ),
  ],
);

// ProjectDeployment — db_table = 'project_deployments', ordering ['-created_at'].
export const projectDeployments = sqliteTable(
  "project_deployments",
  {
    id: uuidPk(),
    project_id: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    environment: text("environment", {
      enum: ["development", "staging", "production"],
    })
      .notNull()
      .default("development"),
    frontend_url: text("frontend_url").notNull(),
    backend_url: text("backend_url").notNull(),
    custom_domain: text("custom_domain"),
    ssl_enabled: integer("ssl_enabled", { mode: "boolean" })
      .notNull()
      .default(false),
    is_active: integer("is_active", { mode: "boolean" })
      .notNull()
      .default(true),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [
    uniqueIndex("unique_project_environment").on(
      t.project_id,
      t.environment,
    ),
  ],
);

// CanvasImage — db_table = 'canvas_images', ordering ['created_at'].
export const canvasImages = sqliteTable("canvas_images", {
  id: uuidPk(),
  project_id: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  filename: text("filename").notNull(),
  file_path: text("file_path").notNull(),
  mime_type: text("mime_type").notNull().default("image/png"),
  file_size: integer("file_size").notNull().default(0),
  x: real("x").notNull().default(0),
  y: real("y").notNull().default(0),
  width: real("width").notNull().default(400),
  height: real("height").notNull().default(300),
  created_at: createdAt(),
});

// CanvasSketch — db_table = 'canvas_sketches'. OneToOne with Project.
export const canvasSketches = sqliteTable("canvas_sketches", {
  id: uuidPk(),
  project_id: text("project_id")
    .notNull()
    .unique()
    .references(() => projects.id, { onDelete: "cascade" }),
  strokes: text("strokes", { mode: "json" })
    .notNull()
    .$defaultFn(() => []),
  created_at: createdAt(),
  updated_at: updatedAt(),
});

// EditorConfig — db_table = 'editor_configs'. OneToOne with Project.
export const editorConfigs = sqliteTable("editor_configs", {
  id: uuidPk(),
  project_id: text("project_id")
    .notNull()
    .unique()
    .references(() => projects.id, { onDelete: "cascade" }),
  zoom: real("zoom").notNull().default(0.65),
  pan_x: real("pan_x").notNull().default(0),
  pan_y: real("pan_y").notNull().default(0),
  background_color: text("background_color").notNull().default("#0a0a0a"),
  selected_frame_id: text("selected_frame_id"),
  last_selected_oids: text("last_selected_oids", { mode: "json" })
    .notNull()
    .$defaultFn(() => []),
  last_open_file: text("last_open_file").notNull().default(""),
  last_undo_stack_size: integer("last_undo_stack_size").notNull().default(0),
  created_at: createdAt(),
  updated_at: updatedAt(),
});

// EditorFrame — db_table = 'editor_frames', ordering ['order', 'created_at'].
export const editorFrames = sqliteTable("editor_frames", {
  id: uuidPk(),
  editor_config_id: text("editor_config_id")
    .notNull()
    .references(() => editorConfigs.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  width: integer("width").notNull().default(1280),
  height: integer("height").notNull().default(800),
  x: real("x").notNull().default(0),
  y: real("y").notNull().default(0),
  order: integer("order").notNull().default(0),
  // bun_monorepo: each frame can show a different scaffolded artifact.
  artifact_id: text("artifact_id"),
  artifact_url: text("artifact_url"),
  created_at: createdAt(),
  updated_at: updatedAt(),
});

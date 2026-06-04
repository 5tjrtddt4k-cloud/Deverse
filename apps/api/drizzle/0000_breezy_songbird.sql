CREATE TABLE `auth_group` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `auth_group_name_unique` ON `auth_group` (`name`);--> statement-breakpoint
CREATE TABLE `auth_group_permissions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`group_id` integer NOT NULL,
	`permission_id` integer NOT NULL,
	FOREIGN KEY (`group_id`) REFERENCES `auth_group`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`permission_id`) REFERENCES `auth_permission`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `auth_group_permissions_group_permission_uniq` ON `auth_group_permissions` (`group_id`,`permission_id`);--> statement-breakpoint
CREATE TABLE `auth_permission` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`content_type_id` integer NOT NULL,
	`codename` text NOT NULL,
	FOREIGN KEY (`content_type_id`) REFERENCES `django_content_type`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `auth_permission_content_type_codename_uniq` ON `auth_permission` (`content_type_id`,`codename`);--> statement-breakpoint
CREATE TABLE `django_content_type` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`app_label` text NOT NULL,
	`model` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `django_content_type_app_label_model_uniq` ON `django_content_type` (`app_label`,`model`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`password` text NOT NULL,
	`last_login` text,
	`is_superuser` integer DEFAULT false NOT NULL,
	`email` text NOT NULL,
	`full_name` text NOT NULL,
	`auth_provider` text DEFAULT 'email' NOT NULL,
	`auth_provider_id` text DEFAULT '' NOT NULL,
	`avatar_url` text,
	`preferences` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`is_staff` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
CREATE TABLE `users_user_groups` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`group_id` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`group_id`) REFERENCES `auth_group`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_user_groups_user_group_uniq` ON `users_user_groups` (`user_id`,`group_id`);--> statement-breakpoint
CREATE TABLE `users_user_user_permissions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`permission_id` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`permission_id`) REFERENCES `auth_permission`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_user_user_permissions_user_permission_uniq` ON `users_user_user_permissions` (`user_id`,`permission_id`);--> statement-breakpoint
CREATE TABLE `authentications_emailverificationtoken` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`token` text NOT NULL,
	`created_at` text NOT NULL,
	`expires_at` text NOT NULL,
	`verified_at` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `authentications_emailverificationtoken_user_id_unique` ON `authentications_emailverificationtoken` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `authentications_emailverificationtoken_token_unique` ON `authentications_emailverificationtoken` (`token`);--> statement-breakpoint
CREATE TABLE `canvas_images` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`filename` text NOT NULL,
	`file_path` text NOT NULL,
	`mime_type` text DEFAULT 'image/png' NOT NULL,
	`file_size` integer DEFAULT 0 NOT NULL,
	`x` real DEFAULT 0 NOT NULL,
	`y` real DEFAULT 0 NOT NULL,
	`width` real DEFAULT 400 NOT NULL,
	`height` real DEFAULT 300 NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `canvas_sketches` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`strokes` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `canvas_sketches_project_id_unique` ON `canvas_sketches` (`project_id`);--> statement-breakpoint
CREATE TABLE `editor_configs` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`zoom` real DEFAULT 0.65 NOT NULL,
	`pan_x` real DEFAULT 0 NOT NULL,
	`pan_y` real DEFAULT 0 NOT NULL,
	`background_color` text DEFAULT '#0a0a0a' NOT NULL,
	`selected_frame_id` text,
	`last_selected_oids` text NOT NULL,
	`last_open_file` text DEFAULT '' NOT NULL,
	`last_undo_stack_size` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `editor_configs_project_id_unique` ON `editor_configs` (`project_id`);--> statement-breakpoint
CREATE TABLE `editor_frames` (
	`id` text PRIMARY KEY NOT NULL,
	`editor_config_id` text NOT NULL,
	`name` text NOT NULL,
	`width` integer DEFAULT 1280 NOT NULL,
	`height` integer DEFAULT 800 NOT NULL,
	`x` real DEFAULT 0 NOT NULL,
	`y` real DEFAULT 0 NOT NULL,
	`order` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`editor_config_id`) REFERENCES `editor_configs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `port_allocations` (
	`id` text PRIMARY KEY NOT NULL,
	`port` integer NOT NULL,
	`port_type` text NOT NULL,
	`project_id` text NOT NULL,
	`allocated_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `port_allocations_port_idx` ON `port_allocations` (`port`);--> statement-breakpoint
CREATE UNIQUE INDEX `unique_port_per_type` ON `port_allocations` (`port`,`port_type`);--> statement-breakpoint
CREATE TABLE `project_deployments` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`environment` text DEFAULT 'development' NOT NULL,
	`frontend_url` text NOT NULL,
	`backend_url` text NOT NULL,
	`custom_domain` text,
	`ssl_enabled` integer DEFAULT false NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `unique_project_environment` ON `project_deployments` (`project_id`,`environment`);--> statement-breakpoint
CREATE TABLE `project_env_vars` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`target` text NOT NULL,
	`key` text NOT NULL,
	`encrypted_value` text NOT NULL,
	`is_system` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `unique_project_target_key` ON `project_env_vars` (`project_id`,`target`,`key`);--> statement-breakpoint
CREATE TABLE `projects` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`project_type` text NOT NULL,
	`theme_id` text DEFAULT '' NOT NULL,
	`theme_config` text NOT NULL,
	`stack_type` text DEFAULT 'django_nextjs',
	`data_source_file` text,
	`data_source_url` text,
	`data_schema_cache` text,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`repo_url` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`progress` integer DEFAULT 0 NOT NULL,
	`current_step` text DEFAULT '' NOT NULL,
	`error_message` text DEFAULT '' NOT NULL,
	`agent_paused` integer DEFAULT false NOT NULL,
	`paused_reason` text DEFAULT '' NOT NULL,
	`pod_name` text DEFAULT '' NOT NULL,
	`backend_container_name` text DEFAULT '' NOT NULL,
	`frontend_container_name` text DEFAULT '' NOT NULL,
	`backend_port` integer,
	`frontend_port` integer NOT NULL,
	`aws_instance_id` text DEFAULT '' NOT NULL,
	`last_activity` text NOT NULL,
	`github_backend_repo_url` text,
	`github_frontend_repo_url` text,
	`github_backend_repo_name` text,
	`github_frontend_repo_name` text,
	`github_auto_push` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `project_github_repos` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`repo_full_name` text NOT NULL,
	`repo_id` text NOT NULL,
	`repo_url` text NOT NULL,
	`auto_push` integer DEFAULT true NOT NULL,
	`push_status` text DEFAULT 'idle' NOT NULL,
	`last_pushed_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `project_github_repos_project_id_unique` ON `project_github_repos` (`project_id`);--> statement-breakpoint
CREATE TABLE `user_github_connections` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`github_user_id` text NOT NULL,
	`github_username` text NOT NULL,
	`github_avatar_url` text,
	`encrypted_token` text NOT NULL,
	`scopes` text DEFAULT 'read:user,user:email' NOT NULL,
	`installation_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_github_connections_user_id_unique` ON `user_github_connections` (`user_id`);--> statement-breakpoint
CREATE TABLE `billing_pausedsession` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`project_id` text NOT NULL,
	`thread_id` text NOT NULL,
	`agent_type` text NOT NULL,
	`pause_reason` text NOT NULL,
	`checkpoint_id` text DEFAULT '' NOT NULL,
	`paused_at` text NOT NULL,
	`resumed_at` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `billing_pausedsession_thread_idx` ON `billing_pausedsession` (`thread_id`);--> statement-breakpoint
CREATE INDEX `billing_pausedsession_user_resumed_idx` ON `billing_pausedsession` (`user_id`,`resumed_at`);--> statement-breakpoint
CREATE TABLE `billing_plan` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`display_name` text NOT NULL,
	`price_monthly` text NOT NULL,
	`ai_budget_usd` text NOT NULL,
	`max_projects` integer DEFAULT 3 NOT NULL,
	`container_idle_timeout_minutes` integer DEFAULT 30 NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `billing_plan_name_unique` ON `billing_plan` (`name`);--> statement-breakpoint
CREATE TABLE `billing_tokenusagerecord` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`project_id` text NOT NULL,
	`agent_type` text NOT NULL,
	`model_name` text NOT NULL,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`cache_read_tokens` integer DEFAULT 0 NOT NULL,
	`reasoning_tokens` integer DEFAULT 0 NOT NULL,
	`cost_usd` text NOT NULL,
	`thread_id` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `billing_tokenusagerecord_thread_idx` ON `billing_tokenusagerecord` (`thread_id`);--> statement-breakpoint
CREATE INDEX `billing_tokenusagerecord_user_created_idx` ON `billing_tokenusagerecord` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `billing_tokenusagerecord_project_created_idx` ON `billing_tokenusagerecord` (`project_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `billing_userbilling` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`plan_id` text NOT NULL,
	`ai_balance_usd` text DEFAULT '0' NOT NULL,
	`billing_cycle_start` text NOT NULL,
	`billing_cycle_end` text NOT NULL,
	`total_spent_usd` text DEFAULT '0' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`plan_id`) REFERENCES `billing_plan`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `billing_userbilling_user_id_unique` ON `billing_userbilling` (`user_id`);--> statement-breakpoint
CREATE INDEX `billing_userbilling_user_idx` ON `billing_userbilling` (`user_id`);--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`timestamp` text NOT NULL,
	`event_type` text NOT NULL,
	`user_id` text,
	`user_email` text,
	`action` text NOT NULL,
	`resource_type` text,
	`resource_id` text,
	`ip_address` text,
	`user_agent` text,
	`changes` text,
	`success` integer DEFAULT true NOT NULL,
	`error_message` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `audit_logs_timestamp_idx` ON `audit_logs` (`timestamp`);--> statement-breakpoint
CREATE INDEX `audit_logs_event_type_idx` ON `audit_logs` (`event_type`);--> statement-breakpoint
CREATE INDEX `audit_logs_timestamp_event_idx` ON `audit_logs` (`timestamp`,`event_type`);--> statement-breakpoint
CREATE INDEX `audit_logs_user_timestamp_idx` ON `audit_logs` (`user_id`,`timestamp`);--> statement-breakpoint
CREATE INDEX `audit_logs_resource_idx` ON `audit_logs` (`resource_type`,`resource_id`);--> statement-breakpoint
CREATE TABLE `agent_activities` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`agent_type` text,
	`phase_name` text NOT NULL,
	`phase_title` text NOT NULL,
	`thread_id` text NOT NULL,
	`activity_type` text NOT NULL,
	`label` text NOT NULL,
	`title` text NOT NULL,
	`result` text,
	`status` text DEFAULT 'started' NOT NULL,
	`is_retry_group` integer DEFAULT false NOT NULL,
	`retry_details` text NOT NULL,
	`run_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `agent_activities_project_thread_idx` ON `agent_activities` (`project_id`,`thread_id`);--> statement-breakpoint
CREATE INDEX `agent_activities_created_idx` ON `agent_activities` (`created_at`);--> statement-breakpoint
CREATE INDEX `agent_activities_run_id_idx` ON `agent_activities` (`run_id`);--> statement-breakpoint
CREATE TABLE `chat_message_attachments` (
	`id` text PRIMARY KEY NOT NULL,
	`message_id` integer NOT NULL,
	`filename` text NOT NULL,
	`file_path` text NOT NULL,
	`mime_type` text NOT NULL,
	`file_size` integer NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`message_id`) REFERENCES `chat_messages`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `chat_messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` text NOT NULL,
	`sender` text NOT NULL,
	`content` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `clarification_requests` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` text NOT NULL,
	`phase_name` text NOT NULL,
	`phase_title` text NOT NULL,
	`thread_id` text NOT NULL,
	`question` text NOT NULL,
	`options` text NOT NULL,
	`user_answer` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` text NOT NULL,
	`answered_at` text,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);

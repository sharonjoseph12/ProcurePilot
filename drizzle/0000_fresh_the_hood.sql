CREATE TABLE `audit_log` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`user_id` text NOT NULL,
	`action` text NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`detail` text DEFAULT '{}' NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `audit_org_created_idx` ON `audit_log` (`org_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `login_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `login_attempts_email_idx` ON `login_attempts` (`email`);--> statement-breakpoint
CREATE TABLE `organizations` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`industry` text DEFAULT '' NOT NULL,
	`city` text DEFAULT '' NOT NULL,
	`state` text DEFAULT '' NOT NULL,
	`gstin` text DEFAULT '' NOT NULL,
	`approval_threshold_paise` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `outreach` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`requirement_id` text NOT NULL,
	`supplier_id` text NOT NULL,
	`channel` text NOT NULL,
	`message` text NOT NULL,
	`status` text DEFAULT 'drafted' NOT NULL,
	`sent_at` text,
	`responded_at` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`requirement_id`) REFERENCES `requirements`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `outreach_org_idx` ON `outreach` (`org_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `outreach_requirement_supplier_idx` ON `outreach` (`requirement_id`,`supplier_id`);--> statement-breakpoint
CREATE TABLE `quotes` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`requirement_id` text NOT NULL,
	`supplier_id` text NOT NULL,
	`raw_text` text DEFAULT '' NOT NULL,
	`unit_price_paise` integer NOT NULL,
	`gst_rate_bp` integer DEFAULT 0 NOT NULL,
	`gst_included` integer DEFAULT false NOT NULL,
	`transport_paise` integer DEFAULT 0 NOT NULL,
	`packaging_paise` integer DEFAULT 0 NOT NULL,
	`other_paise` integer DEFAULT 0 NOT NULL,
	`gst_paise` integer NOT NULL,
	`landed_total_paise` integer NOT NULL,
	`landed_unit_paise` integer NOT NULL,
	`delivery_days` integer,
	`payment_terms` text DEFAULT '' NOT NULL,
	`moq` integer,
	`validity` text,
	`specs_note` text DEFAULT '' NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`requirement_id`) REFERENCES `requirements`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `quotes_org_requirement_idx` ON `quotes` (`org_id`,`requirement_id`);--> statement-breakpoint
CREATE INDEX `quotes_org_supplier_idx` ON `quotes` (`org_id`,`supplier_id`);--> statement-breakpoint
CREATE TABLE `requirements` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`created_by` text NOT NULL,
	`title` text NOT NULL,
	`raw_text` text DEFAULT '' NOT NULL,
	`product_name` text NOT NULL,
	`product_key` text NOT NULL,
	`specs` text DEFAULT '' NOT NULL,
	`quantity` integer NOT NULL,
	`unit` text DEFAULT 'pcs' NOT NULL,
	`target_unit_paise` integer,
	`max_unit_paise` integer,
	`delivery_by` text,
	`delivery_location` text DEFAULT '' NOT NULL,
	`quality_notes` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'sourcing' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `requirements_org_status_idx` ON `requirements` (`org_id`,`status`);--> statement-breakpoint
CREATE INDEX `requirements_org_product_idx` ON `requirements` (`org_id`,`product_key`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`expires_at` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `suppliers` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`name` text NOT NULL,
	`contact_name` text DEFAULT '' NOT NULL,
	`phone` text DEFAULT '' NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	`city` text DEFAULT '' NOT NULL,
	`state` text DEFAULT '' NOT NULL,
	`categories` text DEFAULT '' NOT NULL,
	`gstin` text DEFAULT '' NOT NULL,
	`verification` text DEFAULT 'unverified' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `suppliers_org_idx` ON `suppliers` (`org_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `suppliers_org_name_idx` ON `suppliers` (`org_id`,`name`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`password_hash` text NOT NULL,
	`role` text DEFAULT 'buyer' NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `users_org_idx` ON `users` (`org_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_idx` ON `users` (`email`);
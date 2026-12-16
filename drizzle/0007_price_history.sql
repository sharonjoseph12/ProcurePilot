CREATE TABLE `price_history` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`created_by` text NOT NULL,
	`product` text NOT NULL,
	`product_key` text NOT NULL,
	`unit` text NOT NULL,
	`unit_paise` integer NOT NULL,
	`supplier` text NOT NULL,
	`date` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `price_history_observation` ON `price_history` (`org_id`,`product_key`,`unit`,`supplier`,`date`,`unit_paise`);
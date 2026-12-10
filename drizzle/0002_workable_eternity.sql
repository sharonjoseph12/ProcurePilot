CREATE TABLE `deliveries` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`po_id` text NOT NULL,
	`expected_quantity` integer NOT NULL,
	`received_quantity` integer NOT NULL,
	`actual_delivery_date` text NOT NULL,
	`status` text NOT NULL,
	`delay_reported` integer DEFAULT false NOT NULL,
	`revised_delivery_date` text,
	`notes` text DEFAULT '' NOT NULL,
	`recorded_by` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`po_id`) REFERENCES `purchase_orders`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`recorded_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `deliveries_org_po_idx` ON `deliveries` (`org_id`,`po_id`);--> statement-breakpoint
CREATE TABLE `inspections` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`po_id` text NOT NULL,
	`delivery_id` text,
	`inspected_quantity` integer NOT NULL,
	`accepted_quantity` integer NOT NULL,
	`defective_quantity` integer DEFAULT 0 NOT NULL,
	`status` text NOT NULL,
	`defect_notes` text DEFAULT '' NOT NULL,
	`inspector_name` text DEFAULT '' NOT NULL,
	`inspected_at` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`po_id`) REFERENCES `purchase_orders`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`delivery_id`) REFERENCES `deliveries`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `inspections_org_po_idx` ON `inspections` (`org_id`,`po_id`);--> statement-breakpoint
CREATE TABLE `invoices` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`po_id` text NOT NULL,
	`supplier_id` text NOT NULL,
	`invoice_number` text NOT NULL,
	`invoice_date` text NOT NULL,
	`invoiced_quantity` integer NOT NULL,
	`invoiced_unit_paise` integer NOT NULL,
	`invoiced_tax_paise` integer DEFAULT 0 NOT NULL,
	`invoiced_extras_paise` integer DEFAULT 0 NOT NULL,
	`invoiced_total_paise` integer NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`po_id`) REFERENCES `purchase_orders`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `invoices_org_po_idx` ON `invoices` (`org_id`,`po_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `invoices_org_supplier_num_idx` ON `invoices` (`org_id`,`supplier_id`,`invoice_number`);--> statement-breakpoint
CREATE TABLE `purchase_orders` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`negotiation_id` text NOT NULL,
	`requirement_id` text NOT NULL,
	`supplier_id` text NOT NULL,
	`po_number` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`product_name` text NOT NULL,
	`product_key` text NOT NULL,
	`specs` text DEFAULT '' NOT NULL,
	`quantity` integer NOT NULL,
	`unit` text NOT NULL,
	`unit_price_paise` integer NOT NULL,
	`gst_rate_bp` integer DEFAULT 0 NOT NULL,
	`gst_included` integer DEFAULT false NOT NULL,
	`transport_paise` integer DEFAULT 0 NOT NULL,
	`packaging_paise` integer DEFAULT 0 NOT NULL,
	`other_paise` integer DEFAULT 0 NOT NULL,
	`gst_paise` integer NOT NULL,
	`total_paise` integer NOT NULL,
	`landed_unit_paise` integer NOT NULL,
	`payment_terms` text DEFAULT '' NOT NULL,
	`quality_terms` text DEFAULT '' NOT NULL,
	`delivery_location` text DEFAULT '' NOT NULL,
	`promised_delivery_date` text,
	`notes` text DEFAULT '' NOT NULL,
	`approved_by` text,
	`approved_at` text,
	`issued_at` text,
	`acknowledged_at` text,
	`completed_at` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`negotiation_id`) REFERENCES `negotiations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`requirement_id`) REFERENCES `requirements`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`approved_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `po_negotiation_idx` ON `purchase_orders` (`negotiation_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `po_org_number_idx` ON `purchase_orders` (`org_id`,`po_number`);--> statement-breakpoint
CREATE INDEX `po_org_status_idx` ON `purchase_orders` (`org_id`,`status`);--> statement-breakpoint
CREATE INDEX `po_org_supplier_idx` ON `purchase_orders` (`org_id`,`supplier_id`);--> statement-breakpoint
CREATE INDEX `po_org_product_idx` ON `purchase_orders` (`org_id`,`product_key`);--> statement-breakpoint
CREATE TABLE `reconciliations` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`po_id` text NOT NULL,
	`status` text DEFAULT 'matched' NOT NULL,
	`ordered_quantity` integer NOT NULL,
	`received_quantity` integer DEFAULT 0 NOT NULL,
	`accepted_quantity` integer DEFAULT 0 NOT NULL,
	`defective_quantity` integer DEFAULT 0 NOT NULL,
	`invoiced_quantity` integer DEFAULT 0 NOT NULL,
	`po_total_paise` integer NOT NULL,
	`invoiced_total_paise` integer DEFAULT 0 NOT NULL,
	`overbilled_paise` integer DEFAULT 0 NOT NULL,
	`flags_json` text DEFAULT '[]' NOT NULL,
	`resolution_note` text DEFAULT '' NOT NULL,
	`resolved_by` text,
	`resolved_at` text,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`po_id`) REFERENCES `purchase_orders`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`resolved_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `reconciliations_po_idx` ON `reconciliations` (`po_id`);--> statement-breakpoint
CREATE INDEX `reconciliations_org_status_idx` ON `reconciliations` (`org_id`,`status`);
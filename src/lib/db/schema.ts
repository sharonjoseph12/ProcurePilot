import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export type Role = "owner" | "buyer" | "viewer";
export type Verification = "unverified" | "verified";
export type RequirementStatus =
  | "draft"
  | "sourcing"
  | "quoted"
  | "negotiating"
  | "approved"
  | "closed"
  | "cancelled";
export type OutreachChannel = "whatsapp" | "email" | "phone";
export type OutreachStatus = "drafted" | "sent" | "responded" | "no_response";

export const organizations = sqliteTable("organizations", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  industry: text("industry").notNull().default(""),
  city: text("city").notNull().default(""),
  state: text("state").notNull().default(""),
  gstin: text("gstin").notNull().default(""),
  approvalThresholdPaise: integer("approval_threshold_paise").notNull().default(0),
  createdAt: text("created_at").notNull(),
});

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: text("role").$type<Role>().notNull().default("buyer"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("users_org_idx").on(table.orgId),
    uniqueIndex("users_email_idx").on(table.email),
  ],
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: text("expires_at").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("sessions_user_idx").on(table.userId)],
);

export const loginAttempts = sqliteTable(
  "login_attempts",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("login_attempts_email_idx").on(table.email)],
);

export const suppliers = sqliteTable(
  "suppliers",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    contactName: text("contact_name").notNull().default(""),
    phone: text("phone").notNull().default(""),
    email: text("email").notNull().default(""),
    city: text("city").notNull().default(""),
    state: text("state").notNull().default(""),
    categories: text("categories").notNull().default(""),
    gstin: text("gstin").notNull().default(""),
    verification: text("verification").$type<Verification>().notNull().default("unverified"),
    notes: text("notes").notNull().default(""),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("suppliers_org_idx").on(table.orgId),
    uniqueIndex("suppliers_org_name_idx").on(table.orgId, table.name),
  ],
);

export const requirements = sqliteTable(
  "requirements",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id),
    title: text("title").notNull(),
    rawText: text("raw_text").notNull().default(""),
    productName: text("product_name").notNull(),
    productKey: text("product_key").notNull(),
    specs: text("specs").notNull().default(""),
    quantity: integer("quantity").notNull(),
    unit: text("unit").notNull().default("pcs"),
    targetUnitPaise: integer("target_unit_paise"),
    maxUnitPaise: integer("max_unit_paise"),
    deliveryBy: text("delivery_by"),
    deliveryLocation: text("delivery_location").notNull().default(""),
    qualityNotes: text("quality_notes").notNull().default(""),
    status: text("status").$type<RequirementStatus>().notNull().default("sourcing"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("requirements_org_status_idx").on(table.orgId, table.status),
    index("requirements_org_product_idx").on(table.orgId, table.productKey),
  ],
);

export const outreach = sqliteTable(
  "outreach",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    requirementId: text("requirement_id")
      .notNull()
      .references(() => requirements.id, { onDelete: "cascade" }),
    supplierId: text("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "cascade" }),
    channel: text("channel").$type<OutreachChannel>().notNull(),
    message: text("message").notNull(),
    status: text("status").$type<OutreachStatus>().notNull().default("drafted"),
    sentAt: text("sent_at"),
    respondedAt: text("responded_at"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("outreach_org_idx").on(table.orgId),
    uniqueIndex("outreach_requirement_supplier_idx").on(table.requirementId, table.supplierId),
  ],
);

export const quotes = sqliteTable(
  "quotes",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    requirementId: text("requirement_id")
      .notNull()
      .references(() => requirements.id, { onDelete: "cascade" }),
    supplierId: text("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "cascade" }),
    rawText: text("raw_text").notNull().default(""),
    unitPricePaise: integer("unit_price_paise").notNull(),
    gstRateBp: integer("gst_rate_bp").notNull().default(0),
    gstIncluded: integer("gst_included", { mode: "boolean" }).notNull().default(false),
    transportPaise: integer("transport_paise").notNull().default(0),
    packagingPaise: integer("packaging_paise").notNull().default(0),
    otherPaise: integer("other_paise").notNull().default(0),
    gstPaise: integer("gst_paise").notNull(),
    landedTotalPaise: integer("landed_total_paise").notNull(),
    landedUnitPaise: integer("landed_unit_paise").notNull(),
    deliveryDays: integer("delivery_days"),
    paymentTerms: text("payment_terms").notNull().default(""),
    moq: integer("moq"),
    validity: text("validity"),
    specsNote: text("specs_note").notNull().default(""),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("quotes_org_requirement_idx").on(table.orgId, table.requirementId),
    index("quotes_org_supplier_idx").on(table.orgId, table.supplierId),
  ],
);

export const auditLog = sqliteTable(
  "audit_log",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    detail: text("detail").notNull().default("{}"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("audit_org_created_idx").on(table.orgId, table.createdAt)],
);

export const schema = {
  organizations,
  users,
  sessions,
  loginAttempts,
  suppliers,
  requirements,
  outreach,
  quotes,
  auditLog,
};

export type User = typeof users.$inferSelect;
export type Organization = typeof organizations.$inferSelect;
export type Supplier = typeof suppliers.$inferSelect;
export type Requirement = typeof requirements.$inferSelect;
export type Quote = typeof quotes.$inferSelect;
export type Outreach = typeof outreach.$inferSelect;

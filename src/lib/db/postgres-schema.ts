import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type {
  DeliveryStatus,
  DocumentKind,
  DocumentStatus,
  ExtractionProvider,
  InboundStatus,
  InspectionStatus,
  IntegrationChannel,
  NegotiationStatus,
  NotificationKind,
  OutboundStatus,
  OutreachChannel,
  OutreachStatus,
  PoStatus,
  ReconciliationStatus,
  RequirementStatus,
  Role,
  RoundActor,
  RoundKind,
  SystemEventLevel,
  Verification,
} from "./schema";

export const pgOrganizations = pgTable("organizations", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  industry: text("industry").notNull().default(""),
  city: text("city").notNull().default(""),
  state: text("state").notNull().default(""),
  gstin: text("gstin").notNull().default(""),
  approvalThresholdPaise: bigint("approval_threshold_paise", { mode: "number" })
    .notNull()
    .default(0),
  inboundWebhookToken: text("inbound_webhook_token"),
  whatsappPhoneId: text("whatsapp_phone_id").notNull().default(""),
  inboundEmail: text("inbound_email").notNull().default(""),
  ssoDomain: text("sso_domain").notNull().default(""),
  ssoProvider: text("sso_provider").notNull().default(""),
  ssoIssuerUrl: text("sso_issuer_url").notNull().default(""),
  ssoEnabled: boolean("sso_enabled").notNull().default(false),
  createdAt: text("created_at").notNull(),
}, (table) => [
  uniqueIndex("organizations_whatsapp_phone_idx")
    .on(table.whatsappPhoneId)
    .where(sql`${table.whatsappPhoneId} <> ''`),
]);

export const pgUsers = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => pgOrganizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: text("role").$type<Role>().notNull().default("buyer"),
    disabledAt: text("disabled_at"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("users_org_idx").on(table.orgId),
    uniqueIndex("users_email_idx").on(table.email),
  ],
);

export const pgSessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => pgUsers.id, { onDelete: "cascade" }),
    expiresAt: text("expires_at").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("sessions_user_idx").on(table.userId)],
);

export const pgLoginAttempts = pgTable(
  "login_attempts",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("login_attempts_email_idx").on(table.email)],
);

export const pgInvitations = pgTable(
  "invitations",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => pgOrganizations.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role").$type<Role>().notNull().default("buyer"),
    tokenHash: text("token_hash").notNull(),
    invitedBy: text("invited_by")
      .notNull()
      .references(() => pgUsers.id),
    expiresAt: text("expires_at").notNull(),
    acceptedAt: text("accepted_at"),
    revokedAt: text("revoked_at"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("invitations_org_idx").on(table.orgId, table.createdAt),
    uniqueIndex("invitations_token_idx").on(table.tokenHash),
  ],
);

export const pgRateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  resetAt: bigint("reset_at", { mode: "number" }).notNull(),
});

export const pgSystemEvents = pgTable(
  "system_events",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").references(() => pgOrganizations.id, { onDelete: "cascade" }),
    level: text("level").$type<SystemEventLevel>().notNull().default("info"),
    event: text("event").notNull(),
    requestId: text("request_id").notNull().default(""),
    entityType: text("entity_type").notNull().default(""),
    entityId: text("entity_id").notNull().default(""),
    durationMs: integer("duration_ms"),
    message: text("message").notNull(),
    detail: text("detail").notNull().default("{}"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("system_events_org_idx").on(table.orgId, table.createdAt)],
);

export const pgSuppliers = pgTable(
  "suppliers",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => pgOrganizations.id, { onDelete: "cascade" }),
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

export const pgRequirements = pgTable(
  "requirements",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => pgOrganizations.id, { onDelete: "cascade" }),
    createdBy: text("created_by")
      .notNull()
      .references(() => pgUsers.id),
    title: text("title").notNull(),
    rawText: text("raw_text").notNull().default(""),
    productName: text("product_name").notNull(),
    productKey: text("product_key").notNull(),
    specs: text("specs").notNull().default(""),
    quantity: integer("quantity").notNull(),
    unit: text("unit").notNull().default("pcs"),
    targetUnitPaise: bigint("target_unit_paise", { mode: "number" }),
    maxUnitPaise: bigint("max_unit_paise", { mode: "number" }),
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

export const pgOutreach = pgTable(
  "outreach",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => pgOrganizations.id, { onDelete: "cascade" }),
    requirementId: text("requirement_id")
      .notNull()
      .references(() => pgRequirements.id, { onDelete: "cascade" }),
    supplierId: text("supplier_id")
      .notNull()
      .references(() => pgSuppliers.id, { onDelete: "cascade" }),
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

export const pgOutreachFollowUps = pgTable(
  "outreach_follow_ups",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull().references(() => pgOrganizations.id, { onDelete: "cascade" }),
    outreachId: text("outreach_id").notNull().references(() => pgOutreach.id, { onDelete: "cascade" }),
    channel: text("channel").$type<OutreachChannel>().notNull(),
    notes: text("notes").notNull().default(""),
    recordedBy: text("recorded_by").notNull().references(() => pgUsers.id),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("outreach_follow_ups_org_thread_idx").on(table.orgId, table.outreachId)],
);

export const pgQuotes = pgTable(
  "quotes",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => pgOrganizations.id, { onDelete: "cascade" }),
    requirementId: text("requirement_id")
      .notNull()
      .references(() => pgRequirements.id, { onDelete: "cascade" }),
    supplierId: text("supplier_id")
      .notNull()
      .references(() => pgSuppliers.id, { onDelete: "cascade" }),
    rawText: text("raw_text").notNull().default(""),
    unitPricePaise: bigint("unit_price_paise", { mode: "number" }).notNull(),
    gstRateBp: integer("gst_rate_bp").notNull().default(0),
    gstIncluded: boolean("gst_included").notNull().default(false),
    transportPaise: bigint("transport_paise", { mode: "number" }).notNull().default(0),
    packagingPaise: bigint("packaging_paise", { mode: "number" }).notNull().default(0),
    otherPaise: bigint("other_paise", { mode: "number" }).notNull().default(0),
    gstPaise: bigint("gst_paise", { mode: "number" }).notNull(),
    landedTotalPaise: bigint("landed_total_paise", { mode: "number" }).notNull(),
    landedUnitPaise: bigint("landed_unit_paise", { mode: "number" }).notNull(),
    deliveryDays: integer("delivery_days"),
    paymentTerms: text("payment_terms").notNull().default(""),
    moq: integer("moq"),
    validity: text("validity"),
    specsNote: text("specs_note").notNull().default(""),
    createdBy: text("created_by")
      .notNull()
      .references(() => pgUsers.id),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("quotes_org_requirement_idx").on(table.orgId, table.requirementId),
    index("quotes_org_supplier_idx").on(table.orgId, table.supplierId),
  ],
);

export const pgNegotiations = pgTable(
  "negotiations",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => pgOrganizations.id, { onDelete: "cascade" }),
    requirementId: text("requirement_id")
      .notNull()
      .references(() => pgRequirements.id, { onDelete: "cascade" }),
    quoteId: text("quote_id")
      .notNull()
      .references(() => pgQuotes.id, { onDelete: "cascade" }),
    supplierId: text("supplier_id")
      .notNull()
      .references(() => pgSuppliers.id, { onDelete: "cascade" }),
    status: text("status").$type<NegotiationStatus>().notNull().default("active"),
    targetUnitPaise: bigint("target_unit_paise", { mode: "number" }).notNull(),
    maxUnitPaise: bigint("max_unit_paise", { mode: "number" }),
    openingUnitPaise: bigint("opening_unit_paise", { mode: "number" }).notNull(),
    currentActor: text("current_actor").$type<RoundActor>().notNull().default("supplier"),
    currentUnitPricePaise: bigint("current_unit_price_paise", { mode: "number" }).notNull(),
    currentGstRateBp: integer("current_gst_rate_bp").notNull().default(0),
    currentGstIncluded: boolean("current_gst_included").notNull().default(false),
    currentTransportPaise: bigint("current_transport_paise", { mode: "number" })
      .notNull()
      .default(0),
    currentPackagingPaise: bigint("current_packaging_paise", { mode: "number" })
      .notNull()
      .default(0),
    currentOtherPaise: bigint("current_other_paise", { mode: "number" })
      .notNull()
      .default(0),
    currentGstPaise: bigint("current_gst_paise", { mode: "number" }).notNull(),
    currentLandedTotalPaise: bigint("current_landed_total_paise", { mode: "number" }).notNull(),
    currentLandedUnitPaise: bigint("current_landed_unit_paise", { mode: "number" }).notNull(),
    currentDeliveryDays: integer("current_delivery_days"),
    currentPaymentTerms: text("current_payment_terms").notNull().default(""),
    currentCreditDays: integer("current_credit_days"),
    currentMoq: integer("current_moq"),
    roundCount: integer("round_count").notNull().default(0),
    submittedBy: text("submitted_by").references(() => pgUsers.id),
    submittedAt: text("submitted_at"),
    approvedBy: text("approved_by").references(() => pgUsers.id),
    approvedAt: text("approved_at"),
    overrideReason: text("override_reason").notNull().default(""),
    outcomeNote: text("outcome_note").notNull().default(""),
    createdBy: text("created_by")
      .notNull()
      .references(() => pgUsers.id),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("negotiations_quote_idx").on(table.quoteId),
    index("negotiations_org_req_idx").on(table.orgId, table.requirementId),
    index("negotiations_org_supplier_idx").on(table.orgId, table.supplierId),
    index("negotiations_org_status_idx").on(table.orgId, table.status),
  ],
);

export const pgNegotiationRounds = pgTable(
  "negotiation_rounds",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => pgOrganizations.id, { onDelete: "cascade" }),
    negotiationId: text("negotiation_id")
      .notNull()
      .references(() => pgNegotiations.id, { onDelete: "cascade" }),
    inboundId: text("inbound_id").references(() => pgInboundMessages.id, { onDelete: "restrict" }),
    roundNumber: integer("round_number").notNull(),
    actor: text("actor").$type<RoundActor>().notNull(),
    kind: text("kind").$type<RoundKind>().notNull(),
    unitPricePaise: bigint("unit_price_paise", { mode: "number" }).notNull(),
    gstRateBp: integer("gst_rate_bp").notNull().default(0),
    gstIncluded: boolean("gst_included").notNull().default(false),
    transportPaise: bigint("transport_paise", { mode: "number" }).notNull().default(0),
    packagingPaise: bigint("packaging_paise", { mode: "number" }).notNull().default(0),
    otherPaise: bigint("other_paise", { mode: "number" }).notNull().default(0),
    gstPaise: bigint("gst_paise", { mode: "number" }).notNull(),
    landedTotalPaise: bigint("landed_total_paise", { mode: "number" }).notNull(),
    landedUnitPaise: bigint("landed_unit_paise", { mode: "number" }).notNull(),
    deliveryDays: integer("delivery_days"),
    paymentTerms: text("payment_terms").notNull().default(""),
    creditDays: integer("credit_days"),
    moq: integer("moq"),
    qualityTerms: text("quality_terms").notNull().default(""),
    message: text("message").notNull().default(""),
    rationale: text("rationale").notNull().default(""),
    createdBy: text("created_by")
      .notNull()
      .references(() => pgUsers.id),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("rounds_org_neg_idx").on(table.orgId, table.negotiationId, table.roundNumber),
    uniqueIndex("rounds_inbound_idx").on(table.orgId, table.inboundId),
    uniqueIndex("rounds_neg_num_idx").on(table.negotiationId, table.roundNumber),
  ],
);

export const pgPurchaseOrders = pgTable(
  "purchase_orders",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => pgOrganizations.id, { onDelete: "cascade" }),
    negotiationId: text("negotiation_id")
      .notNull()
      .references(() => pgNegotiations.id, { onDelete: "cascade" }),
    requirementId: text("requirement_id")
      .notNull()
      .references(() => pgRequirements.id, { onDelete: "cascade" }),
    supplierId: text("supplier_id")
      .notNull()
      .references(() => pgSuppliers.id, { onDelete: "cascade" }),
    poNumber: text("po_number").notNull(),
    status: text("status").$type<PoStatus>().notNull().default("draft"),
    productName: text("product_name").notNull(),
    productKey: text("product_key").notNull(),
    specs: text("specs").notNull().default(""),
    quantity: integer("quantity").notNull(),
    unit: text("unit").notNull(),
    unitPricePaise: bigint("unit_price_paise", { mode: "number" }).notNull(),
    gstRateBp: integer("gst_rate_bp").notNull().default(0),
    gstIncluded: boolean("gst_included").notNull().default(false),
    transportPaise: bigint("transport_paise", { mode: "number" }).notNull().default(0),
    packagingPaise: bigint("packaging_paise", { mode: "number" }).notNull().default(0),
    otherPaise: bigint("other_paise", { mode: "number" }).notNull().default(0),
    gstPaise: bigint("gst_paise", { mode: "number" }).notNull(),
    totalPaise: bigint("total_paise", { mode: "number" }).notNull(),
    landedUnitPaise: bigint("landed_unit_paise", { mode: "number" }).notNull(),
    paymentTerms: text("payment_terms").notNull().default(""),
    qualityTerms: text("quality_terms").notNull().default(""),
    deliveryLocation: text("delivery_location").notNull().default(""),
    promisedDeliveryDate: text("promised_delivery_date"),
    notes: text("notes").notNull().default(""),
    approvedBy: text("approved_by").references(() => pgUsers.id),
    approvedAt: text("approved_at"),
    issuedAt: text("issued_at"),
    acknowledgedAt: text("acknowledged_at"),
    completedAt: text("completed_at"),
    createdBy: text("created_by")
      .notNull()
      .references(() => pgUsers.id),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("po_negotiation_idx").on(table.negotiationId),
    uniqueIndex("po_org_number_idx").on(table.orgId, table.poNumber),
    index("po_org_status_idx").on(table.orgId, table.status),
    index("po_org_supplier_idx").on(table.orgId, table.supplierId),
    index("po_org_product_idx").on(table.orgId, table.productKey),
  ],
);

export const pgDeliveries = pgTable(
  "deliveries",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => pgOrganizations.id, { onDelete: "cascade" }),
    poId: text("po_id")
      .notNull()
      .references(() => pgPurchaseOrders.id, { onDelete: "cascade" }),
    expectedQuantity: integer("expected_quantity").notNull(),
    receivedQuantity: integer("received_quantity").notNull(),
    actualDeliveryDate: text("actual_delivery_date").notNull(),
    status: text("status").$type<DeliveryStatus>().notNull(),
    delayReported: boolean("delay_reported").notNull().default(false),
    revisedDeliveryDate: text("revised_delivery_date"),
    notes: text("notes").notNull().default(""),
    recordedBy: text("recorded_by")
      .notNull()
      .references(() => pgUsers.id),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("deliveries_org_po_idx").on(table.orgId, table.poId)],
);

export const pgInspections = pgTable(
  "inspections",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => pgOrganizations.id, { onDelete: "cascade" }),
    poId: text("po_id")
      .notNull()
      .references(() => pgPurchaseOrders.id, { onDelete: "cascade" }),
    deliveryId: text("delivery_id").references(() => pgDeliveries.id, {
      onDelete: "set null",
    }),
    inspectedQuantity: integer("inspected_quantity").notNull(),
    acceptedQuantity: integer("accepted_quantity").notNull(),
    defectiveQuantity: integer("defective_quantity").notNull().default(0),
    status: text("status").$type<InspectionStatus>().notNull(),
    defectNotes: text("defect_notes").notNull().default(""),
    inspectorName: text("inspector_name").notNull().default(""),
    inspectedAt: text("inspected_at").notNull(),
    createdBy: text("created_by")
      .notNull()
      .references(() => pgUsers.id),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("inspections_org_po_idx").on(table.orgId, table.poId)],
);

export const pgInvoices = pgTable(
  "invoices",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => pgOrganizations.id, { onDelete: "cascade" }),
    poId: text("po_id")
      .notNull()
      .references(() => pgPurchaseOrders.id, { onDelete: "cascade" }),
    supplierId: text("supplier_id")
      .notNull()
      .references(() => pgSuppliers.id, { onDelete: "cascade" }),
    invoiceNumber: text("invoice_number").notNull(),
    invoiceDate: text("invoice_date").notNull(),
    invoicedQuantity: integer("invoiced_quantity").notNull(),
    invoicedUnitPaise: bigint("invoiced_unit_paise", { mode: "number" }).notNull(),
    invoicedTaxPaise: bigint("invoiced_tax_paise", { mode: "number" }).notNull().default(0),
    invoicedExtrasPaise: bigint("invoiced_extras_paise", { mode: "number" })
      .notNull()
      .default(0),
    invoicedTotalPaise: bigint("invoiced_total_paise", { mode: "number" }).notNull(),
    notes: text("notes").notNull().default(""),
    createdBy: text("created_by")
      .notNull()
      .references(() => pgUsers.id),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("invoices_org_po_idx").on(table.orgId, table.poId),
    uniqueIndex("invoices_org_supplier_num_idx").on(
      table.orgId,
      table.supplierId,
      table.invoiceNumber,
    ),
  ],
);

export const pgReconciliations = pgTable(
  "reconciliations",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => pgOrganizations.id, { onDelete: "cascade" }),
    poId: text("po_id")
      .notNull()
      .references(() => pgPurchaseOrders.id, { onDelete: "cascade" }),
    status: text("status").$type<ReconciliationStatus>().notNull().default("matched"),
    orderedQuantity: integer("ordered_quantity").notNull(),
    receivedQuantity: integer("received_quantity").notNull().default(0),
    acceptedQuantity: integer("accepted_quantity").notNull().default(0),
    defectiveQuantity: integer("defective_quantity").notNull().default(0),
    invoicedQuantity: integer("invoiced_quantity").notNull().default(0),
    poTotalPaise: bigint("po_total_paise", { mode: "number" }).notNull(),
    invoicedTotalPaise: bigint("invoiced_total_paise", { mode: "number" })
      .notNull()
      .default(0),
    overbilledPaise: bigint("overbilled_paise", { mode: "number" }).notNull().default(0),
    flagsJson: text("flags_json").notNull().default("[]"),
    resolutionNote: text("resolution_note").notNull().default(""),
    resolvedBy: text("resolved_by").references(() => pgUsers.id),
    resolvedAt: text("resolved_at"),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("reconciliations_po_idx").on(table.poId),
    index("reconciliations_org_status_idx").on(table.orgId, table.status),
  ],
);

export const pgDocumentUploads = pgTable(
  "document_uploads",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => pgOrganizations.id, { onDelete: "cascade" }),
    kind: text("kind").$type<DocumentKind>().notNull(),
    requirementId: text("requirement_id").references(() => pgRequirements.id, {
      onDelete: "set null",
    }),
    poId: text("po_id").references(() => pgPurchaseOrders.id, {
      onDelete: "set null",
    }),
    supplierId: text("supplier_id").references(() => pgSuppliers.id, {
      onDelete: "set null",
    }),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    byteSize: integer("byte_size").notNull(),
    sha256: text("sha256").notNull(),
    storagePath: text("storage_path").notNull(),
    status: text("status").$type<DocumentStatus>().notNull().default("needs_review"),
    provider: text("provider").$type<ExtractionProvider>().notNull().default("none"),
    extractedText: text("extracted_text").notNull().default(""),
    extractedJson: text("extracted_json").notNull().default("{}"),
    warningText: text("warning_text").notNull().default(""),
    linkedEntityType: text("linked_entity_type"),
    linkedEntityId: text("linked_entity_id"),
    uploadedBy: text("uploaded_by").references(() => pgUsers.id),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("docs_org_status_idx").on(table.orgId, table.status)],
);

export const pgInboundMessages = pgTable(
  "inbound_messages",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => pgOrganizations.id, { onDelete: "cascade" }),
    channel: text("channel").$type<IntegrationChannel>().notNull(),
    requirementId: text("requirement_id").references(() => pgRequirements.id, { onDelete: "set null" }),
    externalMessageId: text("external_message_id").notNull(),
    senderAddress: text("sender_address").notNull(),
    supplierId: text("supplier_id").references(() => pgSuppliers.id, {
      onDelete: "set null",
    }),
    documentId: text("document_id").references(() => pgDocumentUploads.id, {
      onDelete: "set null",
    }),
    subject: text("subject").notNull().default(""),
    body: text("body").notNull().default(""),
    status: text("status").$type<InboundStatus>().notNull().default("pending_review"),
    parsedJson: text("parsed_json").notNull().default("{}"),
    receivedAt: text("received_at").notNull(),
  },
  (table) => [
    uniqueIndex("inbound_org_ext_idx").on(
      table.orgId,
      table.channel,
      table.externalMessageId,
    ),
    index("inbound_org_status_idx").on(table.orgId, table.status),
  ],
);

export const pgOutboundMessages = pgTable(
  "outbound_messages",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => pgOrganizations.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    supplierId: text("supplier_id")
      .notNull()
      .references(() => pgSuppliers.id, { onDelete: "cascade" }),
    channel: text("channel").$type<IntegrationChannel>().notNull(),
    recipient: text("recipient").notNull(),
    body: text("body").notNull(),
    status: text("status").$type<OutboundStatus>().notNull(),
    providerMessageId: text("provider_message_id").notNull().default(""),
    errorMessage: text("error_message").notNull().default(""),
    createdBy: text("created_by")
      .notNull()
      .references(() => pgUsers.id),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("outbound_org_entity_idx").on(table.orgId, table.entityType, table.entityId),
  ],
);

export const pgNotifications = pgTable(
  "notifications",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => pgOrganizations.id, { onDelete: "cascade" }),
    recipientRole: text("recipient_role").$type<"all" | "owner">().notNull().default("all"),
    kind: text("kind").$type<NotificationKind>().notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    linkUrl: text("link_url").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    dedupeKey: text("dedupe_key"),
    readAt: text("read_at"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("notifications_org_read_idx").on(table.orgId, table.readAt, table.createdAt),
    uniqueIndex("notifications_org_dedupe_idx").on(table.orgId, table.dedupeKey),
  ],
);

export const pgAuditLog = pgTable(
  "audit_log",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => pgOrganizations.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => pgUsers.id),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    detail: text("detail").notNull().default("{}"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("audit_org_created_idx").on(table.orgId, table.createdAt)],
);

export const pgPriceHistory = pgTable("price_history", {
  id: text("id").primaryKey(),
  orgId: text("org_id").notNull().references(() => pgOrganizations.id, { onDelete: "cascade" }),
  createdBy: text("created_by").notNull().references(() => pgUsers.id),
  product: text("product").notNull(),
  productKey: text("product_key").notNull(),
  unit: text("unit").notNull(),
  unitPaise: bigint("unit_paise", { mode: "number" }).notNull(),
  supplier: text("supplier").notNull(),
  date: text("date").notNull(),
  createdAt: text("created_at").notNull(),
}, t => [uniqueIndex("price_history_observation").on(t.orgId,t.productKey,t.unit,t.supplier,t.date,t.unitPaise)]);

export const pgBuyingThreads = pgTable("buying_threads", {
  id: text("id").primaryKey(),
  orgId: text("org_id").notNull().references(() => pgOrganizations.id),
  creator: text("creator").notNull().references(() => pgUsers.id),
  mailbox: text("mailbox").notNull(),
  revision: integer("revision").notNull().default(0),
  data: text("data").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const pgSchema = {
  buyingThreads: pgBuyingThreads,
  priceHistory: pgPriceHistory,
  organizations: pgOrganizations,
  users: pgUsers,
  sessions: pgSessions,
  loginAttempts: pgLoginAttempts,
  invitations: pgInvitations,
  rateLimits: pgRateLimits,
  systemEvents: pgSystemEvents,
  suppliers: pgSuppliers,
  requirements: pgRequirements,
  outreach: pgOutreach,
  outreachFollowUps: pgOutreachFollowUps,
  quotes: pgQuotes,
  negotiations: pgNegotiations,
  negotiationRounds: pgNegotiationRounds,
  purchaseOrders: pgPurchaseOrders,
  deliveries: pgDeliveries,
  inspections: pgInspections,
  invoices: pgInvoices,
  reconciliations: pgReconciliations,
  documentUploads: pgDocumentUploads,
  inboundMessages: pgInboundMessages,
  outboundMessages: pgOutboundMessages,
  notifications: pgNotifications,
  auditLog: pgAuditLog,
};

/**
 * Foreign-key safe insertion order (parents before children) for SQLite -> PostgreSQL migration.
 */
export const PG_TABLE_ORDER = [
  "organizations",
  "users",
  "buying_threads",
  "price_history",
  "sessions",
  "login_attempts",
  "invitations",
  "rate_limits",
  "system_events",
  "suppliers",
  "requirements",
  "outreach",
  "outreach_follow_ups",
  "quotes",
  "negotiations",
  "purchase_orders",
  "deliveries",
  "inspections",
  "invoices",
  "reconciliations",
  "document_uploads",
  "inbound_messages",
  "negotiation_rounds",
  "outbound_messages",
  "notifications",
  "audit_log",
] as const;

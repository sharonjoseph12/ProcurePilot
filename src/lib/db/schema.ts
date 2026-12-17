import { sql } from "drizzle-orm";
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
export type NegotiationStatus =
  | "active"
  | "pending_approval"
  | "agreed"
  | "walked_away"
  | "rejected";
export type RoundActor = "buyer" | "supplier";
export type RoundKind = "counteroffer" | "supplier_offer" | "note";
export type PoStatus =
  | "draft"
  | "awaiting_approval"
  | "sent"
  | "acknowledged"
  | "partially_delivered"
  | "completed"
  | "cancelled";
export type DeliveryStatus = "received" | "partial" | "delayed";
export type InspectionStatus = "passed" | "partial_pass" | "failed";
export type ReconciliationStatus = "matched" | "discrepancy_open" | "resolved";
export type DocumentKind = "quote" | "invoice";
export type DocumentStatus = "extracted" | "needs_review" | "confirmed" | "dismissed";
export type ExtractionProvider =
  | "ollama"
  | "local_ocr"
  | "deterministic_pdf"
  | "deterministic_text"
  | "gemini"
  | "openai"
  | "none";
export type IntegrationChannel = "whatsapp" | "email";
export type InboundStatus = "pending_review" | "confirmed" | "dismissed";
export type OutboundStatus = "sent" | "failed";
export type NotificationKind =
  | "approval_needed"
  | "delay"
  | "discrepancy"
  | "inbound_message";
export type SystemEventLevel = "info" | "warn" | "error";

export const organizations = sqliteTable("organizations", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  industry: text("industry").notNull().default(""),
  city: text("city").notNull().default(""),
  state: text("state").notNull().default(""),
  gstin: text("gstin").notNull().default(""),
  approvalThresholdPaise: integer("approval_threshold_paise").notNull().default(0),
  inboundWebhookToken: text("inbound_webhook_token"),
  whatsappPhoneId: text("whatsapp_phone_id").notNull().default(""),
  inboundEmail: text("inbound_email").notNull().default(""),
  ssoDomain: text("sso_domain").notNull().default(""),
  ssoProvider: text("sso_provider").notNull().default(""),
  ssoIssuerUrl: text("sso_issuer_url").notNull().default(""),
  ssoEnabled: integer("sso_enabled", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull(),
}, (table) => [
  uniqueIndex("organizations_whatsapp_phone_idx")
    .on(table.whatsappPhoneId)
    .where(sql`${table.whatsappPhoneId} <> ''`),
]);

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
    disabledAt: text("disabled_at"),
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

export const outreachFollowUps = sqliteTable(
  "outreach_follow_ups",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    outreachId: text("outreach_id").notNull().references(() => outreach.id, { onDelete: "cascade" }),
    channel: text("channel").$type<OutreachChannel>().notNull(),
    notes: text("notes").notNull().default(""),
    recordedBy: text("recorded_by").notNull().references(() => users.id),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("outreach_follow_ups_org_thread_idx").on(table.orgId, table.outreachId)],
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

export const negotiations = sqliteTable(
  "negotiations",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    requirementId: text("requirement_id")
      .notNull()
      .references(() => requirements.id, { onDelete: "cascade" }),
    quoteId: text("quote_id")
      .notNull()
      .references(() => quotes.id, { onDelete: "cascade" }),
    supplierId: text("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "cascade" }),
    status: text("status").$type<NegotiationStatus>().notNull().default("active"),
    targetUnitPaise: integer("target_unit_paise").notNull(),
    maxUnitPaise: integer("max_unit_paise"),
    openingUnitPaise: integer("opening_unit_paise").notNull(),
    currentActor: text("current_actor").$type<RoundActor>().notNull().default("supplier"),
    currentUnitPricePaise: integer("current_unit_price_paise").notNull(),
    currentGstRateBp: integer("current_gst_rate_bp").notNull().default(0),
    currentGstIncluded: integer("current_gst_included", { mode: "boolean" })
      .notNull()
      .default(false),
    currentTransportPaise: integer("current_transport_paise").notNull().default(0),
    currentPackagingPaise: integer("current_packaging_paise").notNull().default(0),
    currentOtherPaise: integer("current_other_paise").notNull().default(0),
    currentGstPaise: integer("current_gst_paise").notNull(),
    currentLandedTotalPaise: integer("current_landed_total_paise").notNull(),
    currentLandedUnitPaise: integer("current_landed_unit_paise").notNull(),
    currentDeliveryDays: integer("current_delivery_days"),
    currentPaymentTerms: text("current_payment_terms").notNull().default(""),
    currentCreditDays: integer("current_credit_days"),
    currentMoq: integer("current_moq"),
    roundCount: integer("round_count").notNull().default(0),
    submittedBy: text("submitted_by").references(() => users.id),
    submittedAt: text("submitted_at"),
    approvedBy: text("approved_by").references(() => users.id),
    approvedAt: text("approved_at"),
    overrideReason: text("override_reason").notNull().default(""),
    outcomeNote: text("outcome_note").notNull().default(""),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id),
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

export const negotiationRounds = sqliteTable(
  "negotiation_rounds",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    negotiationId: text("negotiation_id")
      .notNull()
      .references(() => negotiations.id, { onDelete: "cascade" }),
    inboundId: text("inbound_id").references(() => inboundMessages.id, { onDelete: "restrict" }),
    roundNumber: integer("round_number").notNull(),
    actor: text("actor").$type<RoundActor>().notNull(),
    kind: text("kind").$type<RoundKind>().notNull(),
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
    creditDays: integer("credit_days"),
    moq: integer("moq"),
    qualityTerms: text("quality_terms").notNull().default(""),
    message: text("message").notNull().default(""),
    rationale: text("rationale").notNull().default(""),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("rounds_org_neg_idx").on(table.orgId, table.negotiationId, table.roundNumber),
    uniqueIndex("rounds_neg_num_idx").on(table.negotiationId, table.roundNumber),
    uniqueIndex("rounds_inbound_idx").on(table.orgId, table.inboundId),
  ],
);

export const purchaseOrders = sqliteTable(
  "purchase_orders",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    negotiationId: text("negotiation_id")
      .notNull()
      .references(() => negotiations.id, { onDelete: "cascade" }),
    requirementId: text("requirement_id")
      .notNull()
      .references(() => requirements.id, { onDelete: "cascade" }),
    supplierId: text("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "cascade" }),
    poNumber: text("po_number").notNull(),
    status: text("status").$type<PoStatus>().notNull().default("draft"),
    productName: text("product_name").notNull(),
    productKey: text("product_key").notNull(),
    specs: text("specs").notNull().default(""),
    quantity: integer("quantity").notNull(),
    unit: text("unit").notNull(),
    unitPricePaise: integer("unit_price_paise").notNull(),
    gstRateBp: integer("gst_rate_bp").notNull().default(0),
    gstIncluded: integer("gst_included", { mode: "boolean" }).notNull().default(false),
    transportPaise: integer("transport_paise").notNull().default(0),
    packagingPaise: integer("packaging_paise").notNull().default(0),
    otherPaise: integer("other_paise").notNull().default(0),
    gstPaise: integer("gst_paise").notNull(),
    totalPaise: integer("total_paise").notNull(),
    landedUnitPaise: integer("landed_unit_paise").notNull(),
    paymentTerms: text("payment_terms").notNull().default(""),
    qualityTerms: text("quality_terms").notNull().default(""),
    deliveryLocation: text("delivery_location").notNull().default(""),
    promisedDeliveryDate: text("promised_delivery_date"),
    notes: text("notes").notNull().default(""),
    approvedBy: text("approved_by").references(() => users.id),
    approvedAt: text("approved_at"),
    issuedAt: text("issued_at"),
    acknowledgedAt: text("acknowledged_at"),
    completedAt: text("completed_at"),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id),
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

export const deliveries = sqliteTable(
  "deliveries",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    poId: text("po_id")
      .notNull()
      .references(() => purchaseOrders.id, { onDelete: "cascade" }),
    expectedQuantity: integer("expected_quantity").notNull(),
    receivedQuantity: integer("received_quantity").notNull(),
    actualDeliveryDate: text("actual_delivery_date").notNull(),
    status: text("status").$type<DeliveryStatus>().notNull(),
    delayReported: integer("delay_reported", { mode: "boolean" }).notNull().default(false),
    revisedDeliveryDate: text("revised_delivery_date"),
    notes: text("notes").notNull().default(""),
    recordedBy: text("recorded_by")
      .notNull()
      .references(() => users.id),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("deliveries_org_po_idx").on(table.orgId, table.poId)],
);

export const inspections = sqliteTable(
  "inspections",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    poId: text("po_id")
      .notNull()
      .references(() => purchaseOrders.id, { onDelete: "cascade" }),
    deliveryId: text("delivery_id").references(() => deliveries.id, {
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
      .references(() => users.id),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("inspections_org_po_idx").on(table.orgId, table.poId)],
);

export const invoices = sqliteTable(
  "invoices",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    poId: text("po_id")
      .notNull()
      .references(() => purchaseOrders.id, { onDelete: "cascade" }),
    supplierId: text("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "cascade" }),
    invoiceNumber: text("invoice_number").notNull(),
    invoiceDate: text("invoice_date").notNull(),
    invoicedQuantity: integer("invoiced_quantity").notNull(),
    invoicedUnitPaise: integer("invoiced_unit_paise").notNull(),
    invoicedTaxPaise: integer("invoiced_tax_paise").notNull().default(0),
    invoicedExtrasPaise: integer("invoiced_extras_paise").notNull().default(0),
    invoicedTotalPaise: integer("invoiced_total_paise").notNull(),
    notes: text("notes").notNull().default(""),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id),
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

export const reconciliations = sqliteTable(
  "reconciliations",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    poId: text("po_id")
      .notNull()
      .references(() => purchaseOrders.id, { onDelete: "cascade" }),
    status: text("status").$type<ReconciliationStatus>().notNull().default("matched"),
    orderedQuantity: integer("ordered_quantity").notNull(),
    receivedQuantity: integer("received_quantity").notNull().default(0),
    acceptedQuantity: integer("accepted_quantity").notNull().default(0),
    defectiveQuantity: integer("defective_quantity").notNull().default(0),
    invoicedQuantity: integer("invoiced_quantity").notNull().default(0),
    poTotalPaise: integer("po_total_paise").notNull(),
    invoicedTotalPaise: integer("invoiced_total_paise").notNull().default(0),
    overbilledPaise: integer("overbilled_paise").notNull().default(0),
    flagsJson: text("flags_json").notNull().default("[]"),
    resolutionNote: text("resolution_note").notNull().default(""),
    resolvedBy: text("resolved_by").references(() => users.id),
    resolvedAt: text("resolved_at"),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("reconciliations_po_idx").on(table.poId),
    index("reconciliations_org_status_idx").on(table.orgId, table.status),
  ],
);

export const documentUploads = sqliteTable(
  "document_uploads",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    kind: text("kind").$type<DocumentKind>().notNull(),
    requirementId: text("requirement_id").references(() => requirements.id, {
      onDelete: "set null",
    }),
    poId: text("po_id").references(() => purchaseOrders.id, {
      onDelete: "set null",
    }),
    supplierId: text("supplier_id").references(() => suppliers.id, {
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
    uploadedBy: text("uploaded_by").references(() => users.id),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("docs_org_status_idx").on(table.orgId, table.status)],
);

export const inboundMessages = sqliteTable(
  "inbound_messages",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    channel: text("channel").$type<IntegrationChannel>().notNull(),
    externalMessageId: text("external_message_id").notNull(),
    requirementId: text("requirement_id").references(() => requirements.id, { onDelete: "set null" }),
    senderAddress: text("sender_address").notNull(),
    supplierId: text("supplier_id").references(() => suppliers.id, {
      onDelete: "set null",
    }),
    documentId: text("document_id").references(() => documentUploads.id, {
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

export const outboundMessages = sqliteTable(
  "outbound_messages",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    supplierId: text("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "cascade" }),
    channel: text("channel").$type<IntegrationChannel>().notNull(),
    recipient: text("recipient").notNull(),
    body: text("body").notNull(),
    status: text("status").$type<OutboundStatus>().notNull(),
    providerMessageId: text("provider_message_id").notNull().default(""),
    errorMessage: text("error_message").notNull().default(""),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("outbound_org_entity_idx").on(table.orgId, table.entityType, table.entityId)],
);

export const notifications = sqliteTable(
  "notifications",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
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

export const invitations = sqliteTable(
  "invitations",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role").$type<Role>().notNull().default("buyer"),
    tokenHash: text("token_hash").notNull(),
    invitedBy: text("invited_by")
      .notNull()
      .references(() => users.id),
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

export const rateLimits = sqliteTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  resetAt: integer("reset_at").notNull(),
});

export const systemEvents = sqliteTable(
  "system_events",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").references(() => organizations.id, { onDelete: "cascade" }),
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

export const priceHistory = sqliteTable("price_history", {
  id: text("id").primaryKey(),
  orgId: text("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  createdBy: text("created_by").notNull().references(() => users.id),
  product: text("product").notNull(),
  productKey: text("product_key").notNull(),
  unit: text("unit").notNull(),
  unitPaise: integer("unit_paise").notNull(),
  supplier: text("supplier").notNull(),
  date: text("date").notNull(),
  createdAt: text("created_at").notNull(),
}, t => [uniqueIndex("price_history_observation").on(t.orgId,t.productKey,t.unit,t.supplier,t.date,t.unitPaise)]);

export const buyingThreads = sqliteTable("buying_threads", {
  id: text("id").primaryKey(),
  orgId: text("org_id").notNull().references(() => organizations.id),
  creator: text("creator").notNull().references(() => users.id),
  mailbox: text("mailbox").notNull(),
  revision: integer("revision").notNull().default(0),
  data: text("data", { mode: "json" }).$type<import("../buying").Purchase>().notNull(),
  updatedAt: text("updated_at").notNull(),
}, table => [index("buying_org_idx").on(table.orgId, table.updatedAt)]);

export const schema = {
  buyingThreads,
  priceHistory,
  organizations,
  users,
  sessions,
  loginAttempts,
  invitations,
  rateLimits,
  systemEvents,
  suppliers,
  requirements,
  outreach,
  outreachFollowUps,
  quotes,
  negotiations,
  negotiationRounds,
  purchaseOrders,
  deliveries,
  inspections,
  invoices,
  reconciliations,
  documentUploads,
  inboundMessages,
  outboundMessages,
  notifications,
  auditLog,
};

export type User = typeof users.$inferSelect;
export type Organization = typeof organizations.$inferSelect;
export type Invitation = typeof invitations.$inferSelect;
export type SystemEvent = typeof systemEvents.$inferSelect;
export type Supplier = typeof suppliers.$inferSelect;
export type Requirement = typeof requirements.$inferSelect;
export type Quote = typeof quotes.$inferSelect;
export type Outreach = typeof outreach.$inferSelect;
export type Negotiation = typeof negotiations.$inferSelect;
export type NegotiationRound = typeof negotiationRounds.$inferSelect;
export type PurchaseOrder = typeof purchaseOrders.$inferSelect;
export type Delivery = typeof deliveries.$inferSelect;
export type Inspection = typeof inspections.$inferSelect;
export type Invoice = typeof invoices.$inferSelect;
export type Reconciliation = typeof reconciliations.$inferSelect;
export type DocumentUpload = typeof documentUploads.$inferSelect;
export type InboundMessage = typeof inboundMessages.$inferSelect;
export type OutboundMessage = typeof outboundMessages.$inferSelect;
export type Notification = typeof notifications.$inferSelect;

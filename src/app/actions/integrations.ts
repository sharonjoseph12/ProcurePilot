"use server";

import { randomBytes, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, isNull, ne, notInArray } from "drizzle-orm";
import { actionError, IDLE, type ActionState } from "@/lib/action-state";
import { writeAudit } from "@/lib/audit";
import { getChannelStatus, sendChannelDispatch } from "@/lib/channels";
import { readImage } from "@/lib/ocr";
import { getDb } from "@/lib/db";
import {
  documentUploads,
  inboundMessages,
  negotiationRounds,
  negotiations,
  notifications,
  organizations,
  outboundMessages,
  outreach,
  purchaseOrders,
  requirements,
  suppliers,
  type DocumentStatus,
  type ExtractionProvider,
} from "@/lib/db/schema";
import {
  extractTextFromPdfBuffer,
  parseInvoiceText,
  storeUploadFile,
  validateUploadFile,
  type ParsedInvoice,
} from "@/lib/document-extract";
import { extractInvoiceWithLlm, extractQuoteWithLlm, getLlmStatus } from "@/lib/llm";
import { computeLandedCost } from "@/lib/money";
import { parseQuote, type ParsedQuote } from "@/lib/quote-parser";
import { checkRequirementAcceptsQuotes, insertQuoteRecord } from "@/lib/quote-write";
import { requireOwner, requireUser } from "@/lib/session";
import {
  inboundConfirmQuoteSchema,
  notificationReadSchema,
  parseForm,
  sendChannelMessageSchema,
  webhookConfigSchema,
} from "@/lib/validation";

export type ExtractionActionResult<T> =
  | {
      ok: true;
      documentId: string;
      status: DocumentStatus;
      provider: ExtractionProvider;
      extractedText: string;
      fields: T;
      warnings: string[];
    }
  | { ok: false; error: string };

export async function extractDocumentForQuote(
  formData: FormData,
): Promise<ExtractionActionResult<ParsedQuote>> {
  const user = await requireUser();
  if (user.role === "viewer") {
    return { ok: false, error: "Viewers cannot upload or extract documents." };
  }

  const requirementId = String(formData.get("requirementId") ?? "").trim();
  const supplierIdRaw = String(formData.get("supplierId") ?? "").trim();
  const file = formData.get("file");

  if (!requirementId) {
    return { ok: false, error: "Requirement ID is missing." };
  }
  if (!(file instanceof File)) {
    return { ok: false, error: "Choose a PDF or image file to extract." };
  }

  const validFile = validateUploadFile({
    name: file.name,
    type: file.type,
    size: file.size,
  });
  if (!validFile.ok) return validFile;

  const db = getDb();
  const requirement = db
    .select()
    .from(requirements)
    .where(and(eq(requirements.orgId, user.orgId), eq(requirements.id, requirementId)))
    .get();
  if (!requirement) {
    return { ok: false, error: "Requirement not found." };
  }

  let supplierId: string | null = null;
  if (supplierIdRaw) {
    const supplier = db
      .select({ id: suppliers.id })
      .from(suppliers)
      .where(and(eq(suppliers.orgId, user.orgId), eq(suppliers.id, supplierIdRaw)))
      .get();
    if (!supplier) return { ok: false, error: "Supplier not found." };
    supplierId = supplier.id;
  }

  const docId = randomUUID();
  const buffer = Buffer.from(await file.arrayBuffer());
  const { storagePath, sha256 } = storeUploadFile({
    orgId: user.orgId,
    docId,
    fileName: validFile.safeName,
    buffer,
  });

  const embedded = validFile.mimeType === "application/pdf" ? extractTextFromPdfBuffer(buffer) : "";
  const ocrText = embedded.trim().length < 20 ? await readImage(buffer, validFile.mimeType) : "";
  const pdfText = ocrText || embedded;
  const llmStatus = getLlmStatus();

  let provider: ExtractionProvider = "none";
  let status: DocumentStatus = "needs_review";
  let extractedText = pdfText;
  let parsed: ParsedQuote = parseQuote(pdfText, requirement.quantity);

  if (ocrText || pdfText.length >= 20) {
    provider = ocrText ? "local_ocr" : "deterministic_pdf";
    status = parsed.unitPricePaise !== null ? "extracted" : "needs_review";
  }

  if (parsed.unitPricePaise === null && llmStatus.configured) {
    const llmResult = await extractQuoteWithLlm({
      text: pdfText,
      buffer,
      mimeType: validFile.mimeType,
    });
    if (llmResult.ok) {
      provider = llmResult.provider;
      extractedText = llmResult.extractedText || extractedText;
      parsed = llmResult.parsed;
      status = parsed.unitPricePaise !== null ? "extracted" : "needs_review";
    } else {
      parsed.warnings.push("Ollama could not complete extraction. Check the file and enter missing details manually.");
    }
  } else if (!ocrText && pdfText.length < 20 && !llmStatus.configured) {
    provider = "none";
    status = "needs_review";
    parsed = {
      ...parsed,
      warnings: [
        validFile.mimeType.startsWith("image/")
          ? "Local OCR could not read this image. Enter figures manually while reviewing the file."
          : "Local OCR could not read the first page. Enter figures manually.",
      ],
    };
  }

  const now = new Date().toISOString();
  db.transaction((tx) => {
    tx.insert(documentUploads)
      .values({
        id: docId,
        orgId: user.orgId,
        kind: "quote",
        requirementId: requirement.id,
        supplierId,
        fileName: validFile.safeName,
        mimeType: validFile.mimeType,
        byteSize: file.size,
        sha256,
        storagePath,
        status,
        provider,
        extractedText,
        extractedJson: JSON.stringify(parsed),
        warningText: parsed.warnings.join(" | "),
        uploadedBy: user.id,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "document.extract",
      entityType: "document",
      entityId: docId,
      detail: {
        kind: "quote",
        requirementId: requirement.id,
        provider,
        status,
        fileName: validFile.safeName,
      },
    });
  });

  revalidatePath("/app/inbox");
  return {
    ok: true,
    documentId: docId,
    status,
    provider,
    extractedText,
    fields: parsed,
    warnings: parsed.warnings,
  };
}

export async function extractDocumentForInvoice(
  formData: FormData,
): Promise<ExtractionActionResult<ParsedInvoice>> {
  const user = await requireUser();
  if (user.role === "viewer") {
    return { ok: false, error: "Viewers cannot upload or extract invoices." };
  }

  const poId = String(formData.get("poId") ?? "").trim();
  const file = formData.get("file");

  if (!poId) return { ok: false, error: "Purchase order ID is missing." };
  if (!(file instanceof File)) {
    return { ok: false, error: "Choose an invoice PDF or image to extract." };
  }

  const validFile = validateUploadFile({
    name: file.name,
    type: file.type,
    size: file.size,
  });
  if (!validFile.ok) return validFile;

  const db = getDb();
  const po = db
    .select()
    .from(purchaseOrders)
    .where(and(eq(purchaseOrders.orgId, user.orgId), eq(purchaseOrders.id, poId)))
    .get();
  if (!po) return { ok: false, error: "Purchase order not found." };

  const docId = randomUUID();
  const buffer = Buffer.from(await file.arrayBuffer());
  const { storagePath, sha256 } = storeUploadFile({
    orgId: user.orgId,
    docId,
    fileName: validFile.safeName,
    buffer,
  });

  const embedded = validFile.mimeType === "application/pdf" ? extractTextFromPdfBuffer(buffer) : "";
  const ocrText = embedded.trim().length < 20 ? await readImage(buffer, validFile.mimeType) : "";
  const pdfText = ocrText || embedded;
  const llmStatus = getLlmStatus();

  let provider: ExtractionProvider = "none";
  let status: DocumentStatus = "needs_review";
  let extractedText = pdfText;
  // PO defaults can hide a missing billed quantity or rate. Check the file first.
  let parsed: ParsedInvoice = parseInvoiceText(pdfText);

  if (ocrText || pdfText.length >= 20) {
    provider = ocrText ? "local_ocr" : "deterministic_pdf";
    status =
      parsed.invoiceNumber && parsed.invoicedUnitPaise !== null && parsed.invoicedQuantity !== null
        ? "extracted"
        : "needs_review";
  }

  if (status === "needs_review" && llmStatus.configured) {
    const llmResult = await extractInvoiceWithLlm({
      text: pdfText,
      buffer,
      mimeType: validFile.mimeType,
    });
    if (llmResult.ok) {
      provider = llmResult.provider;
      extractedText = llmResult.extractedText || extractedText;
      parsed = llmResult.parsed;
      status =
        parsed.invoiceNumber && parsed.invoicedUnitPaise !== null && parsed.invoicedQuantity !== null
          ? "extracted"
          : "needs_review";
    } else {
      parsed.warnings.push("Ollama could not complete extraction. Check the file and enter missing details manually.");
    }
  } else if (!ocrText && pdfText.length < 20 && !llmStatus.configured) {
    provider = "none";
    status = "needs_review";
    parsed = {
      ...parsed,
      warnings: [
        validFile.mimeType.startsWith("image/")
          ? "Local OCR could not read this image. Verify numbers from the file before saving."
          : "Local OCR could not read the first page. Enter invoice values manually.",
      ],
    };
  }

  if (status === "needs_review") {
    parsed.invoicedQuantity ??= po.quantity;
    parsed.invoicedUnitPaise ??= po.unitPricePaise;
  }

  const now = new Date().toISOString();
  db.transaction((tx) => {
    tx.insert(documentUploads)
      .values({
        id: docId,
        orgId: user.orgId,
        kind: "invoice",
        poId: po.id,
        supplierId: po.supplierId,
        fileName: validFile.safeName,
        mimeType: validFile.mimeType,
        byteSize: file.size,
        sha256,
        storagePath,
        status,
        provider,
        extractedText,
        extractedJson: JSON.stringify(parsed),
        warningText: parsed.warnings.join(" | "),
        uploadedBy: user.id,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "document.extract",
      entityType: "document",
      entityId: docId,
      detail: {
        kind: "invoice",
        poId: po.id,
        provider,
        status,
        fileName: validFile.safeName,
      },
    });
  });

  revalidatePath("/app/inbox");
  return {
    ok: true,
    documentId: docId,
    status,
    provider,
    extractedText,
    fields: parsed,
    warnings: parsed.warnings,
  };
}

export async function confirmInboundAsQuote(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") return actionError("Viewers cannot confirm inbound quotes.");

  const parsed = parseForm(inboundConfirmQuoteSchema, formData);
  if (!parsed.ok) return parsed;
  const data = parsed.data;

  if (data.gstRate > 2800) {
    return actionError("GST rate must be between 0 and 28 percent.", {
      gstRate: "Use a rate between 0 and 28%.",
    });
  }

  const db = getDb();
  const inbound = db
    .select()
    .from(inboundMessages)
    .where(and(eq(inboundMessages.orgId, user.orgId), eq(inboundMessages.id, data.inboundId)))
    .get();
  if (!inbound) return actionError("Inbound message not found.");
  if (inbound.status !== "pending_review") {
    return actionError("This reply was already reviewed.");
  }

  const requirement = db
    .select()
    .from(requirements)
    .where(and(eq(requirements.orgId, user.orgId), eq(requirements.id, data.requirementId)))
    .get();
  const reqError = checkRequirementAcceptsQuotes(requirement);
  if (reqError || !requirement) return actionError(reqError ?? "Requirement not found.");

  const supplier = db
    .select({ id: suppliers.id })
    .from(suppliers)
    .where(and(eq(suppliers.orgId, user.orgId), eq(suppliers.id, data.supplierId)))
    .get();
  if (!supplier) return actionError("Supplier not found.");

  const landed = computeLandedCost({
    unitPricePaise: data.unitPrice,
    quantity: requirement.quantity,
    gstRateBp: data.gstRate,
    gstIncluded: data.gstIncluded,
    transportPaise: data.transport ?? 0,
    packagingPaise: data.packaging ?? 0,
    otherPaise: data.other ?? 0,
  });

  const now = new Date().toISOString();

  const saved = db.transaction((tx) => {
    const claim = tx.update(inboundMessages)
      .set({ status: "confirmed", requirementId: requirement.id, supplierId: data.supplierId })
      .where(and(eq(inboundMessages.orgId, user.orgId), eq(inboundMessages.id, inbound.id),
        eq(inboundMessages.status, "pending_review"))).run();
    if (!claim.changes) return false;
    insertQuoteRecord(tx, {
      orgId: user.orgId,
      userId: user.id,
      requirement,
      supplierId: data.supplierId,
      rawText: data.rawText || inbound.body,
      unitPricePaise: data.unitPrice,
      gstRateBp: data.gstRate,
      gstIncluded: data.gstIncluded,
      transportPaise: data.transport ?? 0,
      packagingPaise: data.packaging ?? 0,
      otherPaise: data.other ?? 0,
      landed,
      deliveryDays: data.deliveryDays,
      paymentTerms: data.paymentTerms,
      moq: data.moq,
      validity: data.validity,
      specsNote: data.specsNote,
      documentId: inbound.documentId,
      auditAction: "inbound.confirm_quote",
      auditExtra: { inboundId: inbound.id },
      now,
    });

    return true;
  });
  if (!saved) return actionError("This reply was already reviewed.");
  revalidatePath("/app/negotiations");

  revalidatePath("/app");
  revalidatePath("/app/inbox");
  revalidatePath("/app/requirements");
  revalidatePath(`/app/requirements/${data.requirementId}`);
  redirect(`/app/requirements/${data.requirementId}`);
}

export async function dismissInboundMessage(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") return actionError("Viewers cannot dismiss inbox messages.");

  const parsed = parseForm(notificationReadSchema, formData);
  if (!parsed.ok) return parsed;

  const db = getDb();
  const msg = db
    .select()
    .from(inboundMessages)
    .where(and(eq(inboundMessages.orgId, user.orgId), eq(inboundMessages.id, parsed.data.id)))
    .get();
  if (!msg) return actionError("Inbound message not found.");

  const now = new Date().toISOString();
  const dismissed = db.transaction((tx) => {
    const claim = tx.update(inboundMessages)
      .set({ status: "dismissed" })
      .where(and(eq(inboundMessages.orgId, user.orgId), eq(inboundMessages.id, msg.id), eq(inboundMessages.status, "pending_review")))
      .run();

    if (!claim.changes) return false;
    if (msg.documentId) {
      tx.update(documentUploads)
        .set({ status: "dismissed", updatedAt: now })
        .where(
          and(
            eq(documentUploads.orgId, user.orgId),
            eq(documentUploads.id, msg.documentId),
            isNull(documentUploads.linkedEntityId),
          ),
        )
        .run();
    }

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "inbound.dismiss",
      entityType: "inbound_message",
      entityId: msg.id,
    });
    return true;
  });
  if (!dismissed) return actionError("This reply was already reviewed.");
  revalidatePath("/app/negotiations");

  revalidatePath("/app/inbox");
  return IDLE;
}

function currentDispatch(orgId: string, request: {
  entityType: string; entityId: string; channel: "email" | "whatsapp";
  recipient: string; body: string; supplierId: string;
}) {
  const db = getDb();
  const contact = request.channel === "email" ? suppliers.email : suppliers.phone;
  const supplier = and(eq(suppliers.orgId, orgId), eq(suppliers.id, request.supplierId), eq(contact, request.recipient));
  if (request.entityType === "outreach") {
    return db.select({ id: outreach.id }).from(outreach)
      .innerJoin(requirements, and(eq(requirements.orgId, orgId), eq(requirements.id, outreach.requirementId)))
      .innerJoin(suppliers, and(supplier, eq(suppliers.id, outreach.supplierId)))
      .where(and(eq(outreach.orgId, orgId), eq(outreach.id, request.entityId),
        eq(outreach.channel, request.channel), eq(outreach.status, "drafted"),
        eq(outreach.message, request.body), notInArray(requirements.status, ["closed", "cancelled"]))).get();
  }
  if (request.entityType !== "negotiation_round") return;
  return db.select({ id: negotiationRounds.id }).from(negotiationRounds)
    .innerJoin(negotiations, and(eq(negotiations.orgId, orgId), eq(negotiations.id, negotiationRounds.negotiationId)))
    .innerJoin(requirements, and(eq(requirements.orgId, orgId), eq(requirements.id, negotiations.requirementId)))
    .innerJoin(suppliers, and(supplier, eq(suppliers.id, negotiations.supplierId)))
    .where(and(eq(negotiationRounds.orgId, orgId), eq(negotiationRounds.id, request.entityId),
      eq(negotiationRounds.actor, "buyer"), eq(negotiationRounds.kind, "counteroffer"),
      eq(negotiationRounds.message, request.body), eq(negotiationRounds.roundNumber, negotiations.roundCount),
      eq(negotiations.status, "active"), notInArray(requirements.status, ["approved", "closed", "cancelled"]))).get();
}

export async function sendChannelMessage(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") return actionError("Viewers cannot dispatch channel messages.");

  const parsed = parseForm(sendChannelMessageSchema, formData);
  if (!parsed.ok) return parsed;

  const db = getDb();
  const channel = parsed.data.channel;
  const channelStatus = getChannelStatus(user.orgId);

  let supplierId = "";
  let supplierName = "";
  let recipient = "";
  let subject = "";
  let body = "";
  let revalidateTarget = "/app/inbox";

  if (parsed.data.entityType === "outreach") {
    const row = db
      .select({
        id: outreach.id,
        requirementId: outreach.requirementId,
        supplierId: outreach.supplierId,
        message: outreach.message,
        productName: requirements.productName,
        supplierName: suppliers.name,
        phone: suppliers.phone,
        email: suppliers.email,
      })
      .from(outreach)
      .innerJoin(requirements, eq(requirements.id, outreach.requirementId))
      .innerJoin(suppliers, eq(suppliers.id, outreach.supplierId))
      .where(and(eq(outreach.orgId, user.orgId), eq(outreach.id, parsed.data.entityId)))
      .get();
    if (!row) return actionError("Outreach draft not found.");

    supplierId = row.supplierId;
    supplierName = row.supplierName;
    recipient = channel === "whatsapp" ? row.phone : row.email;
    subject = `Quotation request — ${row.productName}`;
    body = row.message;
    revalidateTarget = `/app/requirements/${row.requirementId}`;
  } else {
    const row = db
      .select({
        id: negotiationRounds.id,
        negotiationId: negotiationRounds.negotiationId,
        supplierId: negotiations.supplierId,
        message: negotiationRounds.message,
        productName: requirements.productName,
        supplierName: suppliers.name,
        phone: suppliers.phone,
        email: suppliers.email,
      })
      .from(negotiationRounds)
      .innerJoin(negotiations, eq(negotiations.id, negotiationRounds.negotiationId))
      .innerJoin(requirements, eq(requirements.id, negotiations.requirementId))
      .innerJoin(suppliers, eq(suppliers.id, negotiations.supplierId))
      .where(
        and(
          eq(negotiationRounds.orgId, user.orgId),
          eq(negotiationRounds.id, parsed.data.entityId),
          eq(negotiationRounds.actor, "buyer"),
          eq(negotiationRounds.kind, "counteroffer"),
        ),
      )
      .get();
    if (!row) return actionError("Negotiation counteroffer message not found.");

    supplierId = row.supplierId;
    supplierName = row.supplierName;
    recipient = channel === "whatsapp" ? row.phone : row.email;
    subject = `Counteroffer — ${row.productName}`;
    body = row.message;
    revalidateTarget = `/app/negotiations/${row.negotiationId}`;
  }

  if (!recipient) {
    return actionError(
      `Supplier ${supplierName} has no ${channel === "whatsapp" ? "WhatsApp or phone number" : "email address"} recorded.`,
    );
  }
  if (!body.trim()) {
    return actionError("Message body is empty.");
  }

  if (channelStatus[channel].configured && (
    formData.get("recipient") !== recipient ||
    String(formData.get("savedMessage") ?? "").replace(/\r\n/g, "\n") !== body.replace(/\r\n/g, "\n") ||
    !currentDispatch(user.orgId, { ...parsed.data, supplierId, recipient, body })
  )) return actionError("The recipient, message or thread changed. Refresh and review the latest draft.");

  const dispatch =
    (channel === "whatsapp" && !channelStatus.whatsapp.configured) ||
    (channel === "email" && !channelStatus.email.configured)
      ? {
          ok: false as const,
          error:
            channel === "whatsapp"
              ? "WhatsApp Cloud API credentials are not configured."
              : "Resend email credentials are not configured.",
        }
      : await sendChannelDispatch({ orgId: user.orgId, supplierMessage: true, channel, recipient, subject, body });

  const id = randomUUID();
  const now = new Date().toISOString();

  db.transaction((tx) => {
    tx.insert(outboundMessages)
      .values({
        id,
        orgId: user.orgId,
        entityType: parsed.data.entityType,
        entityId: parsed.data.entityId,
        supplierId,
        channel,
        recipient,
        body,
        status: dispatch.ok ? "sent" : "failed",
        providerMessageId: dispatch.ok ? dispatch.providerMessageId : "",
        errorMessage: dispatch.ok ? "" : dispatch.error,
        createdBy: user.id,
        createdAt: now,
      })
      .run();

    if (dispatch.ok && parsed.data.entityType === "outreach") {
      tx.update(outreach)
        .set({ status: "sent", sentAt: now })
        .where(and(eq(outreach.orgId, user.orgId), eq(outreach.id, parsed.data.entityId)))
        .run();
    }

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: dispatch.ok ? "outbound.sent" : "outbound.failed",
      entityType: "outbound_message",
      entityId: id,
      detail: {
        channel,
        entityType: parsed.data.entityType,
        entityId: parsed.data.entityId,
        supplierId,
        error: dispatch.ok ? undefined : dispatch.error,
      },
    });
  });

  revalidatePath(revalidateTarget);
  revalidatePath("/app/inbox");

  if (!dispatch.ok) {
    return actionError(`${dispatch.error} Logged in Inbox for retry.`);
  }
  return IDLE;
}

export async function retryOutboundMessage(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") return actionError("Viewers cannot retry outbound messages.");

  const parsed = parseForm(notificationReadSchema, formData);
  if (!parsed.ok) return parsed;

  const db = getDb();
  const row = db
    .select()
    .from(outboundMessages)
    .where(and(eq(outboundMessages.orgId, user.orgId), eq(outboundMessages.id, parsed.data.id)))
    .get();
  if (!row) return actionError("Outbound message not found.");
  if (row.status === "sent") return IDLE;
  if (!currentDispatch(user.orgId, row)) {
    return actionError("This message is no longer current. Open the latest supplier conversation.");
  }

  const dispatch = await sendChannelDispatch({
    orgId: user.orgId, supplierMessage: true,
    channel: row.channel,
    recipient: row.recipient,
    subject: "ProcurePilot Procurement Follow-up",
    body: row.body,
  });

  const now = new Date().toISOString();
  db.transaction((tx) => {
    tx.update(outboundMessages)
      .set({
        status: dispatch.ok ? "sent" : "failed",
        providerMessageId: dispatch.ok ? dispatch.providerMessageId : row.providerMessageId,
        errorMessage: dispatch.ok ? "" : dispatch.error,
      })
      .where(and(eq(outboundMessages.orgId, user.orgId), eq(outboundMessages.id, row.id)))
      .run();

    if (dispatch.ok && row.entityType === "outreach") {
      tx.update(outreach)
        .set({ status: "sent", sentAt: now })
        .where(
          and(
            eq(outreach.orgId, user.orgId),
            eq(outreach.id, row.entityId),
            ne(outreach.status, "responded"),
          ),
        )
        .run();
    }

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: dispatch.ok ? "outbound.retried_sent" : "outbound.retried_failed",
      entityType: "outbound_message",
      entityId: row.id,
      detail: { channel: row.channel, error: dispatch.ok ? undefined : dispatch.error },
    });
  });

  revalidatePath("/app/inbox");
  if (!dispatch.ok) return actionError(dispatch.error);
  return IDLE;
}

export async function markNotificationRead(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") return actionError("Viewers cannot modify notifications.");

  const parsed = parseForm(notificationReadSchema, formData);
  if (!parsed.ok) return parsed;

  const now = new Date().toISOString();
  const cond =
    user.role === "owner"
      ? and(eq(notifications.orgId, user.orgId), eq(notifications.id, parsed.data.id))
      : and(
          eq(notifications.orgId, user.orgId),
          eq(notifications.id, parsed.data.id),
          eq(notifications.recipientRole, "all"),
        );

  getDb().update(notifications).set({ readAt: now }).where(cond).run();

  revalidatePath("/app");
  revalidatePath("/app/inbox");
  return IDLE;
}

export async function markAllNotificationsRead(): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") return actionError("Viewers cannot modify notifications.");

  const now = new Date().toISOString();
  const cond =
    user.role === "owner"
      ? and(eq(notifications.orgId, user.orgId), isNull(notifications.readAt))
      : and(
          eq(notifications.orgId, user.orgId),
          isNull(notifications.readAt),
          eq(notifications.recipientRole, "all"),
        );

  getDb().update(notifications).set({ readAt: now }).where(cond).run();

  revalidatePath("/app");
  revalidatePath("/app/inbox");
  return IDLE;
}

export async function rotateWebhookConfig(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireOwner();
  const parsed = parseForm(webhookConfigSchema, formData);
  if (!parsed.ok) return parsed;

  const db = getDb();
  const org = db
    .select({
      inboundWebhookToken: organizations.inboundWebhookToken,
    })
    .from(organizations)
    .where(eq(organizations.id, user.orgId))
    .get();
  if (!org) return actionError("Organization not found.");

  const whatsappPhoneId = parsed.data.whatsappPhoneId || "";
  if (whatsappPhoneId) {
    const conflict = db
      .select({ id: organizations.id })
      .from(organizations)
      .where(
        and(
          eq(organizations.whatsappPhoneId, whatsappPhoneId),
          ne(organizations.id, user.orgId),
        ),
      )
      .get();
    if (conflict) {
      return actionError(
        "This WhatsApp phone number ID is already connected to another workspace.",
        { whatsappPhoneId: "Already connected to another workspace." },
      );
    }
  }

  const nextToken =
    parsed.data.rotateToken || !org.inboundWebhookToken
      ? randomBytes(24).toString("hex")
      : org.inboundWebhookToken;

  db.transaction((tx) => {
    tx.update(organizations)
      .set({
        inboundWebhookToken: nextToken,
        whatsappPhoneId,
        inboundEmail: parsed.data.inboundEmail || "",
      })
      .where(eq(organizations.id, user.orgId))
      .run();

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "integrations.update",
      entityType: "organization",
      entityId: user.orgId,
      detail: {
        rotatedToken: parsed.data.rotateToken || !org.inboundWebhookToken,
        hasWhatsappPhoneId: Boolean(parsed.data.whatsappPhoneId),
        hasInboundEmail: Boolean(parsed.data.inboundEmail),
      },
    });
  });

  revalidatePath("/app/settings");
  revalidatePath("/app/inbox");
  return IDLE;
}

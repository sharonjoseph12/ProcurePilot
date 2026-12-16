import { randomUUID, timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { and, eq, inArray, isNotNull, isNull, notInArray } from "drizzle-orm";
import { writeAudit } from "@/lib/audit";
import {
  normalizeInboundWebhookPayload,
  normalizePhoneNumber,
  readDeliveryNotice,
  verifyWhatsAppSignature,
} from "@/lib/channels";
import { getDb } from "@/lib/db";
import {
  documentUploads,
  inboundMessages,
  organizations,
  outreach,
  purchaseOrders,
  requirements,
  suppliers,
  users,
} from "@/lib/db/schema";
import {
  extractTextFromPdfBuffer,
  storeUploadFile,
  validateUploadFile,
} from "@/lib/document-extract";
import { extractQuoteWithLlm, getLlmStatus } from "@/lib/llm";
import { recordNotification } from "@/lib/notifications";
import { logSystemEvent } from "@/lib/observability";
import { parseQuote } from "@/lib/quote-parser";
import { readProviderEvent } from "@/lib/provider-events";
import { consumeRateLimit } from "@/lib/rate-limit";

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

function extractEmailAddress(raw: string): string {
  const angled = raw.match(/<([^>]+)>/);
  return (angled?.[1] ?? raw).trim().toLowerCase();
}

export async function GET(request: NextRequest) {
  const mode = request.nextUrl.searchParams.get("hub.mode");
  const token = request.nextUrl.searchParams.get("hub.verify_token") ?? "";
  const challenge = request.nextUrl.searchParams.get("hub.challenge") ?? "";
  const expected = process.env.WHATSAPP_VERIFY_TOKEN?.trim() ?? "";

  if (mode === "subscribe" && expected && timingSafeMatch(token, expected)) {
    return new NextResponse(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }
  return NextResponse.json({ error: "Verification failed" }, { status: 403 });
}

export async function POST(request: NextRequest) {
  const started = Date.now();
  const requestId = request.headers.get("x-request-id")?.trim() || randomUUID();
  const sourceIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown";
  const tokenHint = request.headers.get("x-webhook-token")?.trim().slice(0, 12) || "";
  const rateLimitKey = tokenHint ? `webhook:tok:${tokenHint}` : `webhook:ip:${sourceIp}`;

  const rl = consumeRateLimit({
    key: rateLimitKey,
    limit: 60,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    logSystemEvent({
      level: "warn",
      event: "webhook.rate_limited",
      requestId,
      message: `Webhook rate limit exceeded for ${rateLimitKey}`,
    });
    return NextResponse.json(
      { error: "Rate limit exceeded" },
      {
        status: 429,
        headers: {
          "Retry-After": String(rl.retryAfterSec),
          "X-Request-Id": requestId,
        },
      },
    );
  }

  const rawBody = await request.text();
  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    logSystemEvent({
      level: "warn",
      event: "webhook.invalid_json",
      requestId,
      message: "Invalid JSON webhook payload",
    });
    return NextResponse.json(
      { error: "Invalid JSON payload" },
      { status: 400, headers: { "X-Request-Id": requestId } },
    );
  }

  let providerOrg: string | undefined;
  if (request.headers.has("x-wacrm-signature") || request.headers.has("svix-signature")) {
    try {
      const event = await readProviderEvent(request.headers, rawBody, payload);
      if (event.status !== 200) return new NextResponse(null, { status: event.status });
      providerOrg = event.orgId;
      payload = event.item;
    } catch {
      return NextResponse.json({ error: "Could not retrieve provider record" }, { status: 502 });
    }
  }

  const normalized = normalizeInboundWebhookPayload(payload);
  if (!normalized.ok) {
    return NextResponse.json(
      { error: normalized.error },
      { status: 400, headers: { "X-Request-Id": requestId } },
    );
  }
  if (normalized.items.length === 0) {
    return NextResponse.json(
      { ok: true, processed: 0, duplicates: 0 },
      { headers: { "X-Request-Id": requestId } },
    );
  }

  const db = getDb();
  const headerToken =
    request.headers.get("x-webhook-token")?.trim() ||
    request.nextUrl.searchParams.get("token")?.trim() ||
    "";
  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim() || "";
  const signature = request.headers.get("x-hub-signature-256");

  let orgId: string;
  if (providerOrg) {
    orgId = providerOrg;
  } else if (headerToken) {
    const matchedOrg = db
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.inboundWebhookToken, headerToken))
      .get();
    if (!matchedOrg) {
      return NextResponse.json({ error: "Unauthorized webhook token" }, { status: 401 });
    }
    orgId = matchedOrg.id;
  } else {
    const phoneId = normalized.items.find((item) => item.phoneNumberId)?.phoneNumberId;
    if (!phoneId || normalized.items.some((item) => item.phoneNumberId !== phoneId)
      || !appSecret || !verifyWhatsAppSignature(rawBody, signature, appSecret)) {
      return NextResponse.json({ error: "Unauthorized inbound webhook" }, { status: 401 });
    }
    const matchedOrgs = db
      .select({ id: organizations.id })
      .from(organizations)
      .where(and(
        eq(organizations.id, process.env.WHATSAPP_ORG_ID?.trim() || ""),
        eq(organizations.whatsappPhoneId, phoneId),
        eq(organizations.whatsappPhoneId, process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || ""),
      ))
      .all();
    if (matchedOrgs.length !== 1) {
      return NextResponse.json(
        { error: "Unknown or ambiguous WhatsApp phone ID" },
        { status: 401 },
      );
    }
    orgId = matchedOrgs[0]!.id;
  }

  const ownerActor = db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.orgId, orgId), eq(users.role, "owner"), isNull(users.disabledAt)))
    .get();
  const fallbackActor = ownerActor ?? db.select({ id: users.id }).from(users)
    .where(and(eq(users.orgId, orgId), eq(users.role, "buyer"), isNull(users.disabledAt))).get();
  if (!fallbackActor) {
    return NextResponse.json({ error: "Organization has no active user" }, { status: 400 });
  }

  const orgSuppliers = db
    .select({
      id: suppliers.id,
      name: suppliers.name,
      phone: suppliers.phone,
      email: suppliers.email,
    })
    .from(suppliers)
    .where(eq(suppliers.orgId, orgId))
    .all();

  let processed = 0;
  let duplicates = 0;

  for (const item of normalized.items) {
    const existing = db
      .select({ id: inboundMessages.id })
      .from(inboundMessages)
      .where(
        and(
          eq(inboundMessages.orgId, orgId),
          eq(inboundMessages.channel, item.channel),
          eq(inboundMessages.externalMessageId, item.externalMessageId),
        ),
      )
      .get();
    if (existing) {
      duplicates += 1;
      continue;
    }

    const senderEmail = item.channel === "email" ? extractEmailAddress(item.from) : "";
    const senderDigits = item.channel === "whatsapp" ? normalizePhoneNumber(item.from) : "";

    const matchingSuppliers = orgSuppliers.filter((s) => {
      if (item.channel === "email") {
        return s.email && s.email.trim().toLowerCase() === senderEmail;
      }
      const phoneDigits = normalizePhoneNumber(s.phone);
      return Boolean(senderDigits && phoneDigits === senderDigits);
    });

    const matchedSupplier = matchingSuppliers.length === 1 ? matchingSuppliers[0] : undefined;
    const delayNotice = readDeliveryNotice(item.subject, item.text);

    let documentId: string | null = null;
    let combinedText = item.text;
    let attachmentDocValues: typeof documentUploads.$inferInsert | null = null;

    if (item.attachment) {
      const buffer = Buffer.from(item.attachment.contentBase64, "base64");
      const valid = validateUploadFile({
        name: item.attachment.fileName,
        type: item.attachment.mimeType,
        size: buffer.byteLength,
      });
      if (valid.ok) {
        const docUuid = randomUUID();
        const { storagePath, sha256 } = storeUploadFile({
          orgId,
          docId: docUuid,
          fileName: valid.safeName,
          buffer,
        });
        const pdfText =
          valid.mimeType === "application/pdf" ? extractTextFromPdfBuffer(buffer) : "";
        let extractedText = pdfText;
        let parsedAttachment = parseQuote(pdfText || item.text, 1);
        let provider: "deterministic_pdf" | "gemini" | "openai" | "none" =
          pdfText.length >= 20 ? "deterministic_pdf" : "none";

        if ((pdfText.length < 20 || parsedAttachment.unitPricePaise === null) && getLlmStatus().configured) {
          const llmRes = await extractQuoteWithLlm({
            text: pdfText || item.text,
            buffer,
            mimeType: valid.mimeType,
          });
          if (llmRes.ok) {
            provider = llmRes.provider;
            extractedText = llmRes.extractedText || extractedText;
            parsedAttachment = llmRes.parsed;
          }
        }
        if (extractedText) {
          combinedText = [item.text, extractedText].filter(Boolean).join("\n\n");
        }
        const docNow = new Date().toISOString();
        documentId = docUuid;
        attachmentDocValues = {
          id: docUuid,
          orgId,
          kind: "quote",
          requirementId: null,
          poId: null,
          supplierId: matchedSupplier?.id ?? null,
          fileName: valid.safeName,
          mimeType: valid.mimeType,
          byteSize: buffer.byteLength,
          sha256,
          storagePath,
          status:
            parsedAttachment.unitPricePaise !== null ? "extracted" : "needs_review",
          provider,
          extractedText,
          extractedJson: JSON.stringify(parsedAttachment),
          warningText: parsedAttachment.warnings.join(" | "),
          linkedEntityType: null,
          linkedEntityId: null,
          uploadedBy: null,
          createdAt: docNow,
          updatedAt: docNow,
        };
      }
    }

    const parsedQuote = parseQuote(combinedText, 1);
    const inboundId = randomUUID();
    const now = new Date().toISOString();

    db.transaction((tx) => {
      if (attachmentDocValues) {
        tx.insert(documentUploads).values(attachmentDocValues).run();
      }

      const inserted = tx
        .insert(inboundMessages)
        .values({
          id: inboundId,
          orgId,
          channel: item.channel,
          externalMessageId: item.externalMessageId,
          senderAddress: item.from,
          supplierId: matchedSupplier?.id ?? null,
          documentId,
          subject: item.subject,
          body: combinedText || item.text,
          status: "pending_review",
          parsedJson: JSON.stringify(parsedQuote),
          receivedAt: now,
        })
        .onConflictDoNothing()
        .returning({ id: inboundMessages.id })
        .get();

      if (!inserted) {
        duplicates += 1;
        return;
      }

      const affectedOrder = matchingSuppliers.length === 1 && matchedSupplier && delayNotice.orderNumber
        ? tx.select({ id: purchaseOrders.id, number: purchaseOrders.poNumber })
            .from(purchaseOrders)
            .where(and(
              eq(purchaseOrders.orgId, orgId),
              eq(purchaseOrders.supplierId, matchedSupplier.id),
              eq(purchaseOrders.poNumber, delayNotice.orderNumber),
              inArray(purchaseOrders.status, ["sent", "acknowledged", "partially_delivered"]),
            ))
            .get()
        : undefined;

      // A shared supplier address cannot distinguish two simultaneous requests.
      const candidates = matchedSupplier && !delayNotice.reportsDelay
        ? tx.select({ id: outreach.id, requirementId: outreach.requirementId })
            .from(outreach)
            .innerJoin(requirements, and(eq(requirements.orgId, orgId), eq(requirements.id, outreach.requirementId)))
            .where(and(
              eq(outreach.orgId, orgId),
              eq(outreach.supplierId, matchedSupplier.id),
              eq(outreach.channel, item.channel),
              isNotNull(outreach.sentAt),
              notInArray(requirements.status, ["approved", "closed", "cancelled"]),
            ))
            .limit(2).all()
        : [];
      const match = candidates.length === 1 ? candidates[0] : undefined;
      if (match) {
        tx.update(inboundMessages)
          .set({ requirementId: match.requirementId })
          .where(and(eq(inboundMessages.orgId, orgId), eq(inboundMessages.id, inboundId)))
          .run();
        tx.update(outreach)
          .set({ status: "responded", respondedAt: now })
          .where(and(eq(outreach.orgId, orgId), eq(outreach.id, match.id), isNull(outreach.respondedAt)))
          .run();
      }

      const senderLabel = matchedSupplier?.name ?? item.from;
      recordNotification(tx, {
        orgId,
        recipientRole: "all",
        kind: affectedOrder ? "delay" : "inbound_message",
        title: affectedOrder
          ? `Review supplier delay for ${affectedOrder.number}`
          : `Inbound ${item.channel === "whatsapp" ? "WhatsApp" : "Email"} from ${senderLabel}`,
        body: (item.subject ? `${item.subject}: ` : "") + (combinedText || item.text).slice(0, 140),
        linkUrl: affectedOrder ? `/app/orders/${affectedOrder.id}` : "/app/inbox",
        entityType: affectedOrder ? "purchase_order" : "inbound_message",
        entityId: affectedOrder?.id ?? inboundId,
        dedupeKey: `inbound:${item.channel}:${item.externalMessageId}`,
      });

      writeAudit(tx, {
        orgId,
        userId: fallbackActor.id,
        action: "inbound.receive",
        entityType: "inbound_message",
        entityId: inboundId,
        detail: {
          channel: item.channel,
          externalMessageId: item.externalMessageId,
          suggestedRequirementId: match?.requirementId ?? null,
          matchedSupplierId: matchedSupplier?.id ?? null,
          hasDocument: Boolean(documentId),
          ...(affectedOrder ? { affectedOrderId: affectedOrder.id } : {}),
        },
      });

      processed += 1;
    });
  }

  try {
    revalidatePath("/app");
    revalidatePath("/app/inbox");
  } catch {
    // Direct route invocation in tests has no Next request store.
  }

  logSystemEvent({
    orgId,
    level: "info",
    event: "webhook.processed",
    requestId,
    entityType: "inbound_message",
    durationMs: Date.now() - started,
    message: `Processed ${processed} inbound message(s), skipped ${duplicates} duplicate(s).`,
    detail: { processed, duplicates },
  });

  return NextResponse.json(
    { ok: true, processed, duplicates },
    { headers: { "X-Request-Id": requestId } },
  );
}

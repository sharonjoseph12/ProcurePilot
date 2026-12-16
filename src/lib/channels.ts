import { createHmac, timingSafeEqual } from "node:crypto";
import { replyAddress, waCrmConfig } from "./provider-events";
import { z } from "zod";
import type { IntegrationChannel } from "./db/schema";

export type ChannelStatus = {
  whatsapp: {
    configured: boolean;
    provider: "WaCRM" | "Meta";
    phoneNumberId: string | null;
    verifyTokenConfigured: boolean;
    appSecretConfigured: boolean;
  };
  email: {
    configured: boolean;
    fromAddress: string | null;
  };
};

export function inboundEndpoint(base = process.env.APP_BASE_URL): string | null {
  if (!base || !URL.canParse(base)) return null;
  const url = new URL(base);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
      url.pathname !== "/" || !url.hostname.includes(".") ||
      /(^127\.|^0\.|\.localhost$|\.local$)/i.test(url.hostname)) return null;
  return url.origin + "/api/webhooks/inbound";
}

export function getChannelStatus(orgId: string): ChannelStatus {
  const meta = Boolean(orgId && process.env.WHATSAPP_ORG_ID?.trim() === orgId);
  const resend = Boolean(orgId && process.env.RESEND_INBOUND_ORG_ID?.trim() === orgId);
  const crm = waCrmConfig(orgId);
  const whatsappToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || "";
  const whatsappPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || "";
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN?.trim() || "";
  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim() || "";

  const resendKey = process.env.RESEND_API_KEY?.trim() || "";
  const emailFrom = process.env.EMAIL_FROM?.trim() || "";

  return {
    whatsapp: {
      provider: crm ? "WaCRM" : "Meta",
      configured: Boolean(crm || (meta && whatsappToken && whatsappPhoneId)),
      phoneNumberId: meta && whatsappPhoneId || null,
      verifyTokenConfigured: Boolean(verifyToken),
      appSecretConfigured: Boolean(appSecret),
    },
    email: {
      configured: Boolean(resend && resendKey && emailFrom),
      fromAddress: resend && emailFrom || null,
    },
  };
}

export function normalizePhoneNumber(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `91${digits.slice(1)}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return "";
}

export async function sendChannelDispatch(input: {
  orgId: string;
  supplierMessage?: boolean;
  channel: IntegrationChannel;
  recipient: string;
  subject?: string;
  body: string;
}): Promise<
  { ok: true; providerMessageId: string } | { ok: false; error: string }
> {
  if (!getChannelStatus(input.orgId)[input.channel].configured) {
    return { ok: false, error: "Sending is not configured for this workspace. Check channel settings." };
  }
  if (input.channel === "whatsapp") {
    const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
    const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
    const crm = waCrmConfig(input.orgId);
    if (!crm && (!token || !phoneId)) {
      return {
        ok: false,
        error: "WhatsApp Cloud API is not configured (set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID).",
      };
    }
    const to = normalizePhoneNumber(input.recipient);
    if (!to) {
      return { ok: false, error: `Invalid supplier WhatsApp number: ${input.recipient}` };
    }
    try {
      if (crm) {
        const response = await fetch(`${crm.origin}/api/v1/messages`, {
          method: "POST", redirect: "error",
          headers: { Authorization: `Bearer ${crm.key}`, "Content-Type": "application/json" },
          body: JSON.stringify({ to: `+${to}`, type: "text", text: input.body }),
          signal: AbortSignal.timeout(15000),
        });
        const result = await response.json().catch(() => null);
        const id = result?.data?.whatsapp_message_id || result?.data?.message_id;
        if (!response.ok || typeof id !== "string" || !id) {
          return { ok: false, error: `WaCRM could not confirm delivery to Meta (HTTP ${response.status}). Check WaCRM before retrying.` };
        }
        return { ok: true, providerMessageId: id };
      }
      const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId!)}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to,
          type: "text",
          text: { preview_url: false, body: input.body },
        }),
        signal: AbortSignal.timeout(15000),
      });
      const json = (await res.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
        error?: { message?: string };
      };
      if (!res.ok) {
        return {
          ok: false,
          error: json.error?.message || `WhatsApp API rejected message (${res.status}).`,
        };
      }
      return { ok: true, providerMessageId: json.messages?.[0]?.id ?? "" };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "WhatsApp API request failed.",
      };
    }
  }

  const resendKey = process.env.RESEND_API_KEY?.trim();
  const fromAddress = process.env.EMAIL_FROM?.trim();
  if (!resendKey || !fromAddress) {
    return {
      ok: false,
      error: "Email sending is not configured (set RESEND_API_KEY and EMAIL_FROM).",
    };
  }
  const recipient = input.recipient.trim();
  if (!recipient.includes("@")) {
    return { ok: false, error: `Invalid supplier email address: ${input.recipient}` };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromAddress,
        reply_to: input.supplierMessage ? replyAddress(input.orgId) : undefined,
        to: [recipient],
        subject: input.subject?.trim() || "ProcurePilot Procurement Message",
        text: input.body,
      }),
      signal: AbortSignal.timeout(15000),
    });
    const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) {
      return { ok: false, error: json.message || `Email API rejected message (${res.status}).` };
    }
    return { ok: true, providerMessageId: json.id ?? "" };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Email API request failed.",
    };
  }
}

export function verifyWhatsAppSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string,
): boolean {
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) return false;
  const expected = `sha256=${createHmac("sha256", appSecret).update(rawBody).digest("hex")}`;
  const a = Buffer.from(signatureHeader);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export type NormalizedInboundItem = {
  channel: IntegrationChannel;
  externalMessageId: string;
  phoneNumberId?: string;
  toAddress?: string;
  from: string;
  subject: string;
  text: string;
  attachment?: {
    fileName: string;
    mimeType: string;
    contentBase64: string;
  };
};

const directInboundSchema = z.object({
  channel: z.enum(["whatsapp", "email"]),
  externalMessageId: z.string().min(1).max(200),
  from: z.string().min(1).max(200),
  to: z.string().max(200).optional(),
  subject: z.string().max(300).optional().default(""),
  text: z.string().max(20000).optional().default(""),
  attachment: z
    .object({
      fileName: z.string().min(1).max(180),
      mimeType: z.string().min(1).max(120),
      contentBase64: z.string().min(1),
    })
    .optional(),
});

const metaWebhookSchema = z.object({
  object: z.string().optional(),
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          value: z.object({
            metadata: z
              .object({
                phone_number_id: z.string().optional(),
              })
              .optional(),
            messages: z
              .array(
                z.object({
                  id: z.string().min(1),
                  from: z.string().min(1),
                  type: z.string().optional(),
                  text: z.object({ body: z.string() }).optional(),
                  document: z
                    .object({
                      filename: z.string().optional(),
                      mime_type: z.string().optional(),
                      caption: z.string().optional(),
                    })
                    .optional(),
                  image: z
                    .object({
                      mime_type: z.string().optional(),
                      caption: z.string().optional(),
                    })
                    .optional(),
                }),
              )
              .optional(),
          }),
        }),
      ),
    }),
  ),
});

export function normalizeInboundWebhookPayload(
  payload: unknown,
): { ok: true; items: NormalizedInboundItem[] } | { ok: false; error: string } {
  const direct = directInboundSchema.safeParse(payload);
  if (direct.success) {
    return {
      ok: true,
      items: [
        {
          channel: direct.data.channel,
          externalMessageId: direct.data.externalMessageId.trim(),
          toAddress: direct.data.to?.trim(),
          from: direct.data.from.trim(),
          subject: direct.data.subject.trim(),
          text: direct.data.text.trim(),
          attachment: direct.data.attachment,
        },
      ],
    };
  }

  const meta = metaWebhookSchema.safeParse(payload);
  if (meta.success) {
    const items: NormalizedInboundItem[] = [];
    for (const entry of meta.data.entry) {
      for (const change of entry.changes) {
        const phoneNumberId = change.value.metadata?.phone_number_id;
        for (const msg of change.value.messages ?? []) {
          const textBody =
            msg.text?.body ??
            msg.document?.caption ??
            msg.image?.caption ??
            (msg.document?.filename
              ? `Attached document: ${msg.document.filename}`
              : msg.type === "image"
                ? "Image message received via WhatsApp."
                : "");
          items.push({
            channel: "whatsapp",
            externalMessageId: msg.id,
            phoneNumberId,
            from: msg.from,
            subject: msg.document?.filename ? `WhatsApp document: ${msg.document.filename}` : "",
            text: textBody.trim(),
          });
        }
      }
    }
    return { ok: true, items };
  }

  return { ok: false, error: "Unsupported inbound webhook payload shape." };
}

export function readDeliveryNotice(subject: string, body: string) {
  const [currentMessage = ""] = body.split(/^\s*>|^On .* wrote:/im, 1);
  const text = `${subject}\n${currentMessage}`;
  const delayed = /\b(?:delivery|shipment|dispatch)\s+(?:(?:is|will be|has been)\s+)?(?:delayed|postponed)\b|\b(?:delivery|shipment|dispatch)\s+delay\b/i;
  const uncertain = /\b(?:no|not|possible|potential|may|might|could|if)\b/i;
  const reportsDelay = text.split(/[.!?\n]+/).some((sentence) =>
    delayed.test(sentence) && !uncertain.test(sentence),
  );
  const orderNumbers = [...new Set(text.toUpperCase().match(/\bPO-\d{4}-\d{4,}\b/g) ?? [])];
  return {
    reportsDelay,
    orderNumber: reportsDelay && orderNumbers.length === 1 ? orderNumbers[0] : undefined,
  };
}

import { createHmac, timingSafeEqual } from "node:crypto";
import type { DeliveryStatus } from "./buying";

// WhatsApp Cloud API (Meta). Demo setup: a free test number, a cloudflared
// tunnel to this machine, and the webhook at /api/webhooks/whatsapp.

export function whatsappConfig() {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim();
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN?.trim();
  if (!token || !phoneId || !appSecret || !verifyToken) return null;
  // A local stand-in for Meta's API, for automated tests only.
  const override = process.env.NODE_ENV !== "production" ? process.env.WHATSAPP_API_BASE?.trim() : "";
  const base = override && /^http:\/\/127\.0\.0\.1:\d+$/.test(override) ? override : "https://graph.facebook.com/v21.0";
  return { token, phoneId, appSecret, verifyToken, base };
}

/** Digits with country code; 10-digit Indian numbers get +91. "" when invalid. */
export function waNumber(raw: string) {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return "91" + digits;
  if (digits.length === 11 && digits.startsWith("0")) return "91" + digits.slice(1);
  return digits.length >= 11 && digits.length <= 15 ? digits : "";
}

export class WhatsAppError extends Error {
  constructor(message: string, readonly definitive: boolean) { super(message); }
}

const friendly: Record<number, string> = {
  131047: "The 24-hour WhatsApp window is closed. Ask the supplier to message your business number; the agent resends automatically.",
  131026: "This number can't receive WhatsApp messages.",
  131030: "This number isn't on your Meta test recipient list. Add it under WhatsApp → API Setup.",
  190: "The WhatsApp access token expired. Generate a new one in Meta and update .env.local.",
};

export async function sendWhatsApp(to: string, body: string) {
  const config = whatsappConfig();
  if (!config) throw new WhatsAppError("WhatsApp is not configured.", true);
  let response: Response;
  try {
    response = await fetch(`${config.base}/${encodeURIComponent(config.phoneId)}/messages`, {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
      headers: { Authorization: "Bearer " + config.token, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to,
        type: "text", text: { preview_url: false, body } }),
    });
  } catch {
    // A timeout may follow a successful send: not definitive, never auto-retried.
    throw new WhatsAppError("WhatsApp send unconfirmed. Check the chat before retrying.", false);
  }
  const json = await response.json().catch(() => ({})) as { messages?: { id?: string }[]; error?: { code?: number; message?: string } };
  const id = json.messages?.[0]?.id;
  if (!response.ok || !id) {
    const code = json.error?.code ?? 0;
    throw new WhatsAppError(friendly[code] ?? json.error?.message ?? `WhatsApp rejected the message (HTTP ${response.status}).`, response.status < 500);
  }
  return id;
}

export function validSignature(raw: string, header: string | null, secret: string) {
  if (!header?.startsWith("sha256=")) return false;
  const expected = Buffer.from("sha256=" + createHmac("sha256", secret).update(raw).digest("hex"));
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export type InboundMessage = { id: string; from: string; text: string; context?: string; at: number };
export type StatusUpdate = { id: string; status: DeliveryStatus };

type Value = {
  metadata?: { phone_number_id?: string };
  messages?: {
    id?: string; from?: string; timestamp?: string; type?: string; context?: { id?: string };
    text?: { body?: string }; button?: { text?: string };
    interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
    image?: { caption?: string }; document?: { caption?: string };
  }[];
  statuses?: { id?: string; status?: string }[];
};

/** Reads Meta's webhook body. Only events for our own business number count. */
export function parseWebhook(payload: unknown, phoneId: string) {
  const messages: InboundMessage[] = [];
  const statuses: StatusUpdate[] = [];
  const entries = (payload as { object?: string; entry?: { changes?: { field?: string; value?: Value }[] }[] })?.entry;
  if ((payload as { object?: string })?.object !== "whatsapp_business_account" || !Array.isArray(entries)) return { messages, statuses };
  for (const entry of entries) for (const change of entry.changes ?? []) {
    const value = change.value;
    if (change.field !== "messages" || value?.metadata?.phone_number_id !== phoneId) continue;
    for (const m of value.messages ?? []) {
      const from = waNumber(m.from ?? "");
      if (!m.id || !from) continue;
      const text = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title
        ?? m.image?.caption ?? m.document?.caption ?? "";
      messages.push({ id: m.id, from, text: text.trim().slice(0, 4000) || `[${m.type ?? "unsupported"} message]`,
        context: m.context?.id, at: Number(m.timestamp) * 1000 || Date.now() });
    }
    for (const s of value.statuses ?? []) {
      if (s.id && (s.status === "sent" || s.status === "delivered" || s.status === "read" || s.status === "failed"))
        statuses.push({ id: s.id, status: s.status });
    }
  }
  return { messages, statuses };
}

// Webhook health for the Settings checklist (in memory; resets on restart).
const stats = globalThis as typeof globalThis & { __ppWaStats?: { verifiedAt: number; lastEventAt: number } };
export const webhookStats = stats.__ppWaStats ??= { verifiedAt: 0, lastEventAt: 0 };

import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "./db";
import { organizations } from "./db/schema";

export function waCrmConfig(orgId: string) {
  if (!orgId || process.env.WACRM_ORG_ID?.trim() !== orgId) return null;
  const url = process.env.WACRM_BASE_URL?.trim();
  const key = process.env.WACRM_API_KEY?.trim();
  if (!url || !key || !URL.canParse(url)) return null;
  const base = new URL(url);
  if (base.protocol !== "https:" || base.username || base.password) return null;
  return { origin: base.origin, key };
}

export function replyAddress(orgId: string) {
  if (!orgId || orgId !== process.env.RESEND_INBOUND_ORG_ID?.trim()) return;
  return getDb().select({ address: organizations.inboundEmail }).from(organizations)
    .where(eq(organizations.id, orgId)).get()?.address.trim().toLowerCase() || undefined;
}

function fresh(timestamp: string) {
  return /^\d+$/.test(timestamp) && Math.abs(Date.now() / 1000 - Number(timestamp)) <= 300;
}

function matches(actual: string, expected: string) {
  const provided = Buffer.from(actual);
  const signed = Buffer.from(expected);
  return provided.length === signed.length && timingSafeEqual(provided, signed);
}

function validResend(headers: Headers, raw: string) {
  const secret = process.env.RESEND_WEBHOOK_SECRET?.trim();
  const id = headers.get("svix-id");
  const timestamp = headers.get("svix-timestamp") ?? "";
  if (!secret?.startsWith("whsec_") || !id || !fresh(timestamp)) return false;
  const key = Buffer.from(secret.slice(6), "base64");
  if (!key.length) return false;
  const signature = createHmac("sha256", key).update(`${id}.${timestamp}.${raw}`).digest("base64");
  return headers.get("svix-signature")?.split(" ").some((value) => matches(value, `v1,${signature}`));
}

function validWaCrm(headers: Headers, raw: string) {
  const secret = process.env.WACRM_WEBHOOK_SECRET?.trim();
  const match = /^t=(\d+),v1=([a-f0-9]{64})$/.exec(headers.get("x-wacrm-signature") ?? "");
  if (!secret || !match || !fresh(match[1]!)) return false;
  return matches(match[2]!, createHmac("sha256", secret).update(`${match[1]}.${raw}`).digest("hex"));
}

const waEvent = z.object({
  event: z.literal("message.received"),
  account_id: z.string().min(1),
  data: z.object({
    contact_id: z.uuid(), whatsapp_message_id: z.string().min(1).max(200),
    content_type: z.string(), text: z.string().nullish(),
  }),
});
const emailEvent = z.object({
  type: z.literal("email.received"),
  data: z.object({ email_id: z.uuid(), to: z.array(z.string()) }),
});

async function readProvider(url: string, token: string) {
  const result = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` }, redirect: "error",
    signal: AbortSignal.timeout(6000),
  });
  if (!result.ok) throw new Error("Provider lookup failed");
  return result.json() as Promise<unknown>;
}

export async function readProviderEvent(headers: Headers, raw: string, payload: unknown) {
  const denied = { status: 401 } as const;
  const ignored = { status: 204 } as const;
  if (headers.has("x-wacrm-signature")) {
    if (!validWaCrm(headers, raw)) return denied;
    const event = waEvent.safeParse(payload);
    if (!event.success) return ignored;
    const orgId = process.env.WACRM_ORG_ID?.trim() ?? "";
    const config = waCrmConfig(orgId);
    if (!config || event.data.account_id !== process.env.WACRM_ACCOUNT_ID?.trim()) return denied;
    const message = event.data.data;
    const contact = z.object({ data: z.object({ id: z.string(), phone: z.string().min(1) }) })
      .parse(await readProvider(`${config.origin}/api/v1/contacts/${message.contact_id}`, config.key));
    if (contact.data.id !== message.contact_id) return denied;
    return { status: 200, orgId, item: {
      channel: "whatsapp", externalMessageId: message.whatsapp_message_id,
      from: contact.data.phone, text: message.text?.trim() || `Open the ${message.content_type} in WaCRM.`,
    }} as const;
  }
  if (!validResend(headers, raw)) return denied;
  const event = emailEvent.safeParse(payload);
  if (!event.success) return ignored;
  const orgId = process.env.RESEND_INBOUND_ORG_ID?.trim() ?? "";
  const address = replyAddress(orgId);
  const key = process.env.RESEND_API_KEY?.trim();
  if (!address || !key) return denied;
  if (!event.data.data.to.some((to) => to.trim().toLowerCase() === address)) return ignored;
  const id = event.data.data.email_id;
  const mail = z.object({
    id: z.string(), from: z.string(), subject: z.string().nullish(), text: z.string().nullish(),
  }).parse(await readProvider(`https://api.resend.com/emails/receiving/${id}`, key));
  if (mail.id !== id) return denied;
  return { status: 200, orgId, item: {
    channel: "email", from: mail.from, to: address, externalMessageId: id,
    subject: (mail.subject || "").slice(0, 300),
    text: mail.text?.trim().slice(0, 20000) || "Review the original email in Resend for HTML or attachments.",
  }} as const;
}

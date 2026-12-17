import { after, NextRequest, NextResponse } from "next/server";
import { agentReply, agentRetry, whatsappTransport } from "@/lib/agent";
import { savePurchase, thread, whatsappThreads, type Actor, type Thread } from "@/lib/buying-store";
import { publish } from "@/lib/live";
import { logSystemEvent } from "@/lib/observability";
import { parseWebhook, sendWhatsApp, validSignature, webhookStats, whatsappConfig, type InboundMessage, type StatusUpdate } from "@/lib/whatsapp";

// Meta → cloudflared tunnel → here. Acknowledge immediately (Meta retries slow
// webhooks), then let the agent work in the background.

export async function GET(request: NextRequest) {
  const config = whatsappConfig();
  const params = request.nextUrl.searchParams;
  if (config && params.get("hub.mode") === "subscribe" && params.get("hub.verify_token") === config.verifyToken) {
    webhookStats.verifiedAt = Date.now();
    return new NextResponse(params.get("hub.challenge") ?? "", { headers: { "Content-Type": "text/plain" } });
  }
  return NextResponse.json({ error: "Verification failed" }, { status: 403 });
}

export async function POST(request: NextRequest) {
  const config = whatsappConfig();
  if (!config) return NextResponse.json({ error: "WhatsApp is not configured" }, { status: 503 });
  const raw = await request.text();
  if (!validSignature(raw, request.headers.get("x-hub-signature-256"), config.appSecret))
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  webhookStats.lastEventAt = Date.now();
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  const { messages, statuses } = parseWebhook(payload, config.phoneId);
  const received = Date.now();
  for (const message of messages) after(() => queue(message.from, () => handleMessage(message, received)));
  for (const status of statuses) after(() => handleStatus(status));
  return NextResponse.json({ ok: true });
}

// One job at a time per supplier number, so back-to-back messages and
// duplicate deliveries never race each other's saves.
const store = globalThis as typeof globalThis & { __ppWaQueue?: Map<string, Promise<void>> };
const chains = store.__ppWaQueue ??= new Map();
function queue(key: string, job: () => Promise<void>) {
  const next = (chains.get(key) ?? Promise.resolve()).then(job).catch((error: unknown) => {
    logSystemEvent({ level: "error", event: "whatsapp.process_failed", message: error instanceof Error ? error.message : "unknown" });
  });
  chains.set(key, next);
  void next.finally(() => { if (chains.get(key) === next) chains.delete(key); });
  return next;
}

const greeted = (store as typeof globalThis & { __ppWaGreeted?: Map<string, number> }).__ppWaGreeted ??= new Map<string, number>();

const actor = (row: Thread): Actor => ({ id: row.creator, orgId: row.orgId, role: "buyer" });
const open = (row: Thread) => ["quote", "method"].includes(row.data.phase) || (row.data.phase === "failed" && !!row.data.error);

async function handleMessage(message: InboundMessage, received: number) {
  const mine = whatsappThreads().filter(row => row.data.phone === message.from && open(row));
  // A quoted reply names the exact request; otherwise use the most recent open one.
  const row = mine.find(r => message.context && r.data.messages.some(m => m.id === message.context)) ?? mine[0];
  if (!row) {
    logSystemEvent({ level: "info", event: "whatsapp.unmatched", message: "Message from a number with no open request" });
    // Acknowledge once an hour so a supplier (or a test "hi") sees the line is live.
    const last = greeted.get(message.from) ?? 0;
    if (Date.now() - last > 3600_000) {
      greeted.set(message.from, Date.now());
      await sendWhatsApp(message.from, "Hi! This is the ProcurePilot buying assistant. You're connected ✅ We'll message you here when we have a price request.")
        .catch(() => greeted.delete(message.from));
    }
    if (process.env.NODE_ENV === "development") console.info(`[whatsapp] message from +${message.from} (no open request)`);
    return;
  }
  if (row.data.messages.some(m => m.id === message.id)) return; // Meta redelivery
  const started = Date.now();
  publish({ orgId: row.orgId, id: row.id, state: "thinking" });
  try {
    if (row.data.phase === "failed") {
      // The supplier messaged us, so the 24-hour window is open: resend what was rejected.
      const saved = savePurchase(actor(row), row, { ...row.data,
        messages: [...row.data.messages, { id: message.id, from: "supplier", text: message.text }] }, "reply");
      if (saved) await agentRetry(actor(row), saved, whatsappTransport);
    } else {
      await agentReply(actor(row), row, { id: message.id, text: message.text }, whatsappTransport);
    }
  } finally {
    publish({ orgId: row.orgId, id: row.id, state: "updated" });
    if (process.env.NODE_ENV === "development")
      console.info(`[whatsapp] reply handled in ${Date.now() - started}ms (${started - received}ms queued)`);
  }
}

const rank = { sent: 1, delivered: 2, read: 3, failed: 4 } as const;

async function handleStatus(status: StatusUpdate) {
  const match = whatsappThreads().find(r => r.data.messages.some(m => m.id === status.id));
  if (!match?.data.phone) return;
  await queue(match.data.phone, async () => {
    const row = thread(match.id);
    if (!row) return;
    let changed = false;
    const messages = row.data.messages.map(m => {
      if (m.id !== status.id || (m.status && rank[m.status] >= rank[status.status])) return m;
      changed = true;
      return { ...m, status: status.status };
    });
    if (changed && savePurchase(actor(row), row, { ...row.data, messages }, "delivery"))
      publish({ orgId: row.orgId, id: row.id, state: "updated" });
  });
}

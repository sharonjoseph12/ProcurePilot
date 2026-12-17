import { receive, type Purchase } from "./buying";
import { dispatch, interpret, messageKind, outgoing, wasMethod } from "./buying-mail";
import { savePurchase, type Actor, type Thread } from "./buying-store";
import { sendWhatsApp, WhatsAppError } from "./whatsapp";

// The negotiation agent, independent of channel. Email and WhatsApp differ
// only in how a message is delivered (the Transport) and how replies arrive.
export type Transport = (p: Purchase, id: string, text: string) => Promise<{ lastSent: string; thread?: string }>;

export const gmailTransport = (token: string): Transport => (p, id, text) => dispatch(token, id, p, text);
export const whatsappTransport: Transport = async (p, _id, text) => ({ lastSent: await sendWhatsApp(p.phone ?? "", text) });

/** Sends the agent's next message (request, counter, clarification or payment ask). */
export async function agentSend(actor: Actor, row: Thread, transport: Transport, payment = false) {
  const p = row.data;
  // A clarification keeps the conversation in whichever stage it was in.
  if (p.ask) payment = false;
  const text = outgoing(p, payment, null);
  const stage = payment || (p.ask && wasMethod(p)) ? "method" : "quote";
  let sent;
  try {
    sent = await transport(p, row.id, text);
  } catch (error) {
    // Only a definitive rejection may be resent later; a timeout might have been delivered.
    const definitive = error instanceof WhatsAppError && error.definitive;
    return savePurchase(actor, row, { ...p, phase: "failed",
      error: definitive ? error.message : undefined, retryPayment: definitive ? payment : undefined }, "send_unconfirmed");
  }
  return savePurchase(actor, row, { ...p, ...sent, ask: false, error: undefined, retryPayment: undefined, phase: stage,
    messages: [...p.messages, { id: sent.lastSent, text, from: "agent", kind: messageKind(p, payment), status: "sent" }] },
    p.ask ? "clarify" : "sent");
}

/** Reads a supplier reply with the model, advances the negotiation and answers on the same channel. */
export async function agentReply(actor: Actor, row: Thread, reply: { id: string; text: string; replyTo?: string },
  transport: Transport, before: Purchase = row.data) {
  if (before.messages.some(m => m.id === reply.id)) return;
  const next = receive({ ...before, ...(reply.replyTo ? { replyTo: reply.replyTo } : {}) }, reply.id, reply.text,
    await interpret(reply.text, before));
  if (next === before) return;
  const saved = savePurchase(actor, row, next, "reply");
  if (!saved) return;
  return next.phase === "sending" ? agentSend(actor, saved, transport) : saved;
}

/** Resends a message the provider rejected (e.g. WhatsApp's closed 24-hour window). */
export async function agentRetry(actor: Actor, row: Thread, transport: Transport) {
  const p = row.data;
  if (p.phase !== "failed" || !p.error) return;
  const claimed = savePurchase(actor, row, { ...p, phase: "sending" }, "retry");
  return claimed && agentSend(actor, claimed, transport, p.retryPayment ?? false);
}

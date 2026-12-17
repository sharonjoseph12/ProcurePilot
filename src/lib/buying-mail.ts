import { gmailRead } from "./gmail";
import { mailSummary, mailText, type GmailMessage } from "./gmail-message";
import { amount, priceReply, readReply, stripQuoted, unitPrice, type Purchase } from "./buying";
import { ollamaChat } from "./ollama";

// Turns a supplier email into the canonical text receive() acts on: rules
// first, then the local model for free-form replies. The model's price must
// appear verbatim in the email, so it can never invent a number.
export async function interpret(text: string, p: Purchase): Promise<string> {
  const rule = readReply(text, p);
  if (rule || p.phase !== "quote") return rule ?? text;
  if (/\b(?:plus|extra|excluding|excl\.?|exclusive of|or)\b|\+/i.test(text)) return text;
  const raw = await ollamaChat("documents",
    "You read a supplier's email reply to a buyer's price request. Return JSON only: " +
    '{"kind":"price"|"refuse"|"accept"|"unclear","price_per_piece":number|null,"final":boolean}. ' +
    "price: the email states exactly one all-inclusive price per piece in INR. refuse: no further discount, keeps the earlier price. " +
    "accept: agrees to the buyer's proposed price. final: the supplier says the price is final, firm or their best. " +
    "If there are several prices, conditions or the total only, use unclear.",
    text.slice(0, 2000));
  try {
    const r = JSON.parse(raw ?? "");
    if (r.kind === "refuse" && p.counter) return "No";
    if (r.kind === "accept" && p.counter) return "Agreed";
    if (r.kind !== "price" || typeof r.price_per_piece !== "number") return text;
    const figure = String(r.price_per_piece);
    const price = unitPrice(figure);
    const tokens = text.match(/\d+(?:\.\d+)?/g) ?? [];
    if (!price || !tokens.some(t => unitPrice(t) === price) || !priceReply("₹" + amount(price))) return text;
    return (r.final === true ? "Final ₹" : "₹") + amount(price);
  } catch { return text; }
}

export function outgoing(p: Purchase, payment: boolean, question: string | null) {
  if (payment && p.price) return [
    `We confirm ${p.quantity} pieces of ${p.material} at ₹${amount(p.price)} per piece, total ₹${amount(p.price * p.quantity)}.`,
    "How would you like to be paid? Please reply with just your UPI ID or a Razorpay, Cashfree or PayU checkout link for that total."
  ].join("\n\n");
  const opener = p.rounds === 2 ? "Thank you. Could you confirm your best final price?" :
    question ?? "Could you lower the unit price for the full quantity?";
  const intro = p.counter
    ? `${opener} Our proposal is ₹${amount(p.counter)} per piece for ${p.quantity} pieces of ${p.material}, subject to buyer approval.`
    : `Please quote your all-inclusive price per piece for ${p.quantity} pieces of ${p.material}.`;
  return intro + "\n\nPlease reply with just the price per piece in INR, for example ₹42.50. Prefix it with “Final” if firm. This is a price enquiry, not an order.";
}

export async function dispatch(token: string, id: string, p: Purchase, body: string) {
  const subject = "ProcurePilot | Price request " + id;
  const headers = [
    "To: " + p.email, "Subject: " + subject,
    "MIME-Version: 1.0", "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64",
  ];
  if (p.thread && p.replyTo) headers.push("In-Reply-To: " + p.replyTo, "References: " + p.replyTo);
  const encoded = Buffer.from(body).toString("base64").match(/.{1,76}/g)!.join("\r\n");
  const raw = Buffer.from(headers.join("\r\n") + "\r\n\r\n" + encoded).toString("base64url");
  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ raw, threadId: p.thread }), cache: "no-store", redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("Send failed");
  const sent = await response.json();
  if (!sent.id || !sent.threadId || (p.thread && sent.threadId !== p.thread)) throw new Error("Thread unavailable");
  return { lastSent: String(sent.id), thread: String(sent.threadId) };
}

export async function latestReply(token: string, p: Purchase) {
  if (!p.thread || !p.lastSent) return;
  const { messages } = await gmailRead<{messages: GmailMessage[]}>(token,
    "threads/" + encodeURIComponent(p.thread) + "?format=full");
  const index = messages.findIndex(m => m.id === p.lastSent);
  if (index < 0) return;
  const message = messages.slice(index + 1).reverse().find(m => mailSummary(m).address === p.email.toLowerCase());
  if (!message || p.messages.some(m => m.id === message.id)) return;
  const header = (key: string) => message.payload.headers?.find(h => h.name.toLowerCase() === key)?.value.trim();
  const replyTo = header("message-id");
  if (!replyTo || !/^<[^<>\s]+@[^<>\s]+>$/.test(replyTo) || (header("auto-submitted") ?? "no") !== "no") return;
  const text = stripQuoted(mailText(message.payload)).slice(0, 4000) || "No plain-text reply. Check Gmail.";
  return { id: message.id, replyTo, text };
}

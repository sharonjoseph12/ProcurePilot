import { gmailRead } from "./gmail";
import { mailSummary, mailText, type GmailMessage } from "./gmail-message";
import { amount, paymentDestination, priceReply, readReply, stripQuoted, unitPrice, type MessageKind, type Purchase } from "./buying";
import { ollamaChat } from "./ollama";

const ambiguous = /\b(?:plus|extra|excluding|excl\.?|exclusive of|or)\b|\+/i;
const verbatim = (text: string, price: number) => (text.match(/\d+(?:\.\d+)?/g) ?? []).some(t => unitPrice(t) === price);

// Every supplier reply goes to the local model first. Its answer is only used
// when it can be checked against the email itself (the price or payment ID must
// appear verbatim); otherwise the deterministic rules decide. Returns the
// canonical text receive() acts on, or the original text when unreadable.
export async function interpret(text: string, p: Purchase): Promise<string> {
  return (await modelRead(text, p)) ?? readReply(text, p) ?? text;
}

async function modelRead(text: string, p: Purchase): Promise<string | null> {
  const method = p.phase === "method";
  const raw = await ollamaChat("documents", method
    ? "You read a supplier's message that should say how they want to be paid. Return JSON only: " +
      '{"upi_id":string|null,"link":string|null}. Copy the UPI ID (like name@okaxis) or the https payment link exactly as written. Use null when absent.'
    : "Extract the supplier's offer from their reply (email or WhatsApp). Return JSON only: " +
      '{"price_per_piece":number|null,"kind":"offer"|"refuse"|"accept"|"unclear"}. ' +
      "offer: the supplier writes a price per piece (per piece, each, per unit, per item, a rate), in digits. Put that number in price_per_piece. " +
      "refuse: no number, says they cannot reduce further. accept: no number, agrees to the buyer's proposed price. " +
      "unclear: several different prices, extra charges such as plus GST, conditions, only a total, or no price.",
    // The buyer's last email tells the model what "ok" or "done" refers to.
    "Buyer's message:\n" + ([...p.messages].reverse().find(m => m.from === "agent")?.text.slice(0, 800) ?? "") +
      "\n\nSupplier's reply:\n" + text.slice(0, 2000));
  let r;
  try { r = JSON.parse(raw ?? ""); } catch { return null; }
  if (!r || typeof r !== "object") return null;
  if (method) {
    for (const value of [r.upi_id, r.link]) {
      if (typeof value === "string" && text.includes(value.trim()) && paymentDestination(value.trim(), p)) return value.trim();
    }
    return null;
  }
  if (r.kind === "refuse" && p.counter) return "No";
  if (typeof r.price_per_piece !== "number") return r.kind === "accept" && p.counter ? "Agreed" : null;
  // Small models mislabel kind and finality; trust only a price written in
  // the email, and judge finality from the email's own words.
  const price = unitPrice(String(r.price_per_piece));
  if (!price || ambiguous.test(text) || !verbatim(text, price) || !priceReply("₹" + amount(price))) return null;
  return (/\b(?:final|firm|best and final|last price|lowest)\b/i.test(text) ? "Final ₹" : "₹") + amount(price);
}

export function outgoing(p: Purchase, payment: boolean, question: string | null) {
  return p.channel === "whatsapp" ? chat(p, payment) : email(p, payment, question);
}

function email(p: Purchase, payment: boolean, question: string | null) {
  if (p.ask) return wasMethod(p)
    ? "Thank you. We could not read the payment details. Please reply with just your UPI ID (for example name@okaxis) or a Razorpay, Cashfree or PayU checkout link."
    : "Thank you for your reply. To avoid any misunderstanding, could you please reply with just one all-inclusive price per piece in INR, for example ₹42.50? Prefix it with “Final” if it is your firm price.";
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

// Short, chat-style wording for WhatsApp.
function chat(p: Purchase, payment: boolean) {
  if (p.ask) return wasMethod(p)
    ? "Sorry, I couldn't read the payment details. Please send just your UPI ID (like name@okaxis) or a Razorpay / Cashfree / PayU link."
    : "Sorry, I couldn't read that. Please reply with just one all-inclusive price per piece, like ₹42.50. Add “Final” if it's firm.";
  if (payment && p.price)
    return `Confirmed ✅ ${p.quantity} pcs of ${p.material} at ₹${amount(p.price)}/pc, total ₹${amount(p.price * p.quantity)}.\n\nHow would you like to be paid? Send your UPI ID or a Razorpay / Cashfree / PayU link.`;
  if (p.counter && p.rounds === 2)
    return `Thanks. Our final proposal is ₹${amount(p.counter)}/pc for ${p.quantity} pcs of ${p.material}. What's your best final price?`;
  if (p.counter)
    return `Thanks! Could you do ₹${amount(p.counter)}/pc for ${p.quantity} pcs of ${p.material}? (subject to buyer approval)`;
  return `Hi ${p.supplier}, what's your best all-inclusive price per piece for ${p.quantity} pcs of ${p.material}? Just reply with the price, like ₹42.50. (Price enquiry, not an order.)`;
}

// A clarification during payment collection happens after the buyer confirmed.
export function wasMethod(p: Purchase) {
  return p.messages.some(m => m.from === "agent" && (m.kind === "payment" || /How would you like to be paid\?/.test(m.text)));
}

export function messageKind(p: Purchase, payment: boolean): MessageKind {
  return p.ask ? "clarify" : payment ? "payment" : p.counter ? "counter" : "request";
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

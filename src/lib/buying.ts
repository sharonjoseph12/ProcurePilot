import { parseRupeesToPaise } from "./money";

export type Channel = "email" | "whatsapp";
export type DeliveryStatus = "sent" | "delivered" | "read" | "failed";
export type MessageKind = "request" | "counter" | "clarify" | "payment";

export type Purchase = {
  supplier: string; email: string; material: string; quantity: number;
  mrp: number; limit: number; price?: number; counter?: number; rounds: number;
  phase: "sending" | "quote" | "decision" | "denied" | "approved" | "method" | "pay" | "placed" | "failed";
  thread?: string; lastSent?: string; replyTo?: string;
  messages: { id: string; from: "supplier" | "agent"; text: string; kind?: MessageKind; status?: DeliveryStatus }[];
  /** How the agent talks to this supplier. Older requests are email. */
  channel?: Channel;
  /** Supplier WhatsApp number, digits with country code (WhatsApp requests only). */
  phone?: string;
  /** Why the last send was rejected, when the provider said so definitively. */
  error?: string; retryPayment?: boolean;
  payment?: { label: string; url: string };
  /** Clarification emails sent for unreadable replies; these are not counters. */
  asks?: number; ask?: boolean;
};

export const maxAsks = 2;

export function amount(paise: number) {
  return Math.floor(paise / 100) + "." + String(paise % 100).padStart(2, "0");
}

export function unitPrice(value: string) {
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(value)) return null;
  return parseRupeesToPaise(value) || null;
}

export function priceReply(text: string, counter?: number) {
  if (counter && /^(?:yes|agreed|accepted|confirmed)[.!]?$/i.test(text.trim())) return counter;
  const line = text.trim().replace(/^(?:we can (?:offer|do)|i can (?:offer|do)|we quote|our best price is)\s+/i, "");
  const match = /^(?:final\s+)?(?:(?:my |our )?(?:price|offer|rate)(?: per (?:piece|unit))?\s*(?:is|:|=)?\s*)?(?:₹|inr|rs\.?)?\s*(\d+(?:\.\d{1,2})?)\s*(?:\/-)?\s*(?:rupees|inr|rs\.?)?\s*(?:\/-)?\s*(?:(?:per|\/|a)\s*(?:piece|unit|pc|pcs)|each)?(?:\s+(?:of|for)\s+(?:the\s+)?[a-z][a-z -]{0,40})?[.!]?$/i.exec(line);
  return match ? unitPrice(match[1]!) : null;
}

// Gmail quotes the previous message below the reply, and often wraps the
// "On <date> <name> <address> wrote:" header across two lines.
export function stripQuoted(raw: string) {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const kept: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.trim();
    if (/^>/.test(line) || /^-{2,}\s*(?:original|forwarded) message/i.test(line) || /^--\s*$/.test(line)
      || /^_{5,}$/.test(line) || /^From:\s.+/i.test(line) || /\bwrote:\s*$/i.test(line)
      || (/^On\s/i.test(line) && /\bwrote:/i.test(lines.slice(i, i + 4).join(" ")))) break;
    if (/^sent from my /i.test(line)) continue;
    kept.push(lines[i]!);
  }
  return kept.join("\n").trim();
}

const currencyFigure = /(?:₹|\brs\.?|\binr)\s*\d|\d\s*(?:\/-|rupees|\binr|\brs\b)/i;

// Reduce a natural email ("Hi, we can do ₹45 per piece. Thanks, Ravi") to the
// canonical form receive() understands. Anything ambiguous returns null.
export function readReply(text: string, p: Purchase): string | null {
  const body = text.trim();
  if (!body) return null;
  if (p.phase === "method") {
    const found = new Map<string, string>();
    for (const token of body.split(/\s+/)) {
      const clean = token.replace(/^[<(\["']+|[>)\]"'.,;:!]+$/g, "");
      if (paymentDestination(clean, p)) found.set(clean.toLowerCase(), clean);
    }
    return found.size === 1 ? [...found.values()][0]! : null;
  }
  if (priceReply(body, p.counter)) return body;
  const lines = body.split(/\n|[;!?](?=\s)|\.(?=\s)|,\s/).map(l => l.trim()).filter(Boolean);
  const hasDigits = /\d/.test(body);
  if (!hasDigits && /\b(?:no further discount|price is firm|firm price|same price|can(?:no|')t (?:go|reduce|lower)|not possible|unable to reduce)\b/i.test(body))
    return "No";
  if (!hasDigits && p.counter && lines.some(l => /^(?:yes|ok(?:ay)?|agreed|accepted|confirmed|deal|done)\b/i.test(l))
    && !/\b(?:but|however|if|except|plus)\b/i.test(body)) return "Agreed";
  const priced = lines.map(l => ({ l, price: priceReply(l.replace(/^final[:,]?\s*/i, "")) })).filter(x => x.price);
  const otherMoney = lines.filter(l => !priced.some(x => x.l === l) && currencyFigure.test(l));
  if (priced.length !== 1 || otherMoney.length) return null;
  const final = /\b(?:final|firm|best and final|last price|lowest)\b/i.test(body);
  return (final ? "Final ₹" : "₹") + amount(priced[0]!.price!);
}

export function paymentDestination(text: string, p: Purchase) {
  if (!p.price) return;
  const vpa = /^(?:upi(?: id)?\s*[:=-]?\s*)?([a-z0-9._-]{2,128}@[a-z][a-z0-9]{1,63})$/i.exec(text.trim())?.[1];
  if (vpa) {
    const params = new URLSearchParams({ pa: vpa, pn: p.supplier, am: amount(p.price * p.quantity), cu: "INR" });
    return { label: vpa, url: "upi://pay?" + params };
  }
  try {
    const url = new URL(text.trim());
    if (url.protocol === "https:" && !url.username && !url.password && !url.port &&
        ["rzp.io", "rzp.io.in", "razorpay.me", "payments.cashfree.com", "payu.in"].includes(url.hostname)
        && url.pathname.length > 1) return { label: url.hostname, url: url.href };
  } catch { /* Wait for an unambiguous destination. */ }
}

export function receive(p: Purchase, id: string, text: string, read = text): Purchase {
  if (!["quote", "method"].includes(p.phase) || p.messages.some(m => m.id === id)) return p;
  const next: Purchase = { ...p, messages: [...p.messages, { id, text, from: "supplier" }] };
  if (p.phase === "method") {
    const payment = paymentDestination(read, p);
    return payment ? { ...next, payment, phase: "pay" } : clarify(next);
  }
  if (p.counter && p.price && /^(?:no|no further discount|price is firm|same price)[.!]?$/i.test(read.trim()))
    return { ...next, phase: "decision" };
  const price = priceReply(read, p.counter);
  if (!price) return clarify(next);
  next.price = price;
  // A counter is a nonbinding request. Never expose the private maximum.
  if (price <= Math.min(p.mrp, p.limit) || p.rounds >= 2 || /^final\b/i.test(read) || price === p.counter) {
    return { ...next, phase: "decision" };
  }
  const target = Math.min(p.mrp, Math.floor(p.limit * 98 / 100));
  const counter = Math.max(1, p.rounds === 0 ? Math.floor(target * 95 / 100) : target);
  return { ...next, counter, rounds: p.rounds + 1, phase: "sending" };
}

// Ask the supplier to restate an unreadable reply, at most maxAsks times.
function clarify(p: Purchase): Purchase {
  const asks = p.asks ?? 0;
  return asks < maxAsks ? { ...p, asks: asks + 1, ask: true, phase: "sending" } : p;
}

export function decide(p: Purchase, action: string, owner: boolean, threshold: number): Purchase | null {
  if (action === "deny" && ["decision","quote","failed"].includes(p.phase)) return { ...p, phase: "denied" };
  if (action === "confirm" && p.phase === "decision" && p.price && p.price <= p.limit &&
      (owner || !threshold || p.price * p.quantity < threshold)) return { ...p, phase: "approved" };
  if (action === "paid" && p.phase === "pay" && p.payment) return { ...p, phase: "placed" };
  return null;
}

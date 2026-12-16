import { formatINR } from "./format";
import { normalizeProductKey, parseQuantity, parseRupeesToPaise } from "./money";
import { parseQuote } from "./quote-parser";

export function likelySupplierMail(subject: string) {
  return /\b(?:rfqs?|requests? for quot(?:e|ation)s?|quot(?:ation|e)s?|estimates?|bids?|invoices?|purchase orders?|moq|freight|pricing|revised (?:price|rate)s?|proforma)\b/i.test(subject);
}

const heading = /^[ \t]*(?:#{1,4}[ \t]*)?(?:Quote|Quotation|Offer)[ \t]*(?:#?[A-Z0-9-]+)?[ \t]*[|:–-][ \t]*([^|\n]+)(?:\|([^\n]+))?$/gim;
const money = /(?:₹|INR|Rs\.?)\s*([\d,]+(?:\.\d{1,2})?)/i;
const amount = (s: string) => parseRupeesToPaise(s.match(money)?.[1] ?? "");
const key = (s: string) => normalizeProductKey(s).split(" ").filter(Boolean);

function lineItem(line: string) {
  const match = line.trim().match(/^[-*•]?\s*(?:(\d[\d,]*)\s+)?([a-z][a-z0-9 -]{0,65}?)\s*(?:@|:|at)?\s*(?:₹|INR|Rs\.?)\s*([\d,]+(?:\.\d{1,2})?)(?!\d|\.\d)/i);
  if (!match || /^(?:freight|transport|delivery|total|subtotal|other|shipping|packing charges|quoted on|alternative|discount)\b/i.test(match[2]!)) return null;
  const minimum = parseQuantity(line.match(/(?:minimum|moq)\s*[:=]?\s*([\d,]+)/i)?.[1] ?? "");
  const quantity = parseQuantity(match[1] ?? "") ?? minimum;
  const price = parseRupeesToPaise(match[3]!);
  if (!price) return null;
  const total = quantity && Number.isSafeInteger(price * quantity) ? price * quantity : null;
  return { name: match[2]!.trim(), price, quantity, minimum, total };
}

function taxBasis(text: string) {
  if (/\b(?:before|exclud(?:es?|ing)|plus|excl\.?)\s+GST|GST\s+extra/i.test(text)) return "Before GST";
  if (/\b(?:including|inclusive of|with)\s+GST|GST\s+included/i.test(text)) return "GST included";
  return null;
}

// Estimate only an explicit, unambiguous deposit on a reconciled quote.
export function advanceEstimate(payment: string | undefined, total: number) {
  if (!payment || !Number.isSafeInteger(total) || total <= 0) return null;
  const match = payment.match(/^(\d{1,3})(?:\.(\d{1,2}))?\s*%\s*(?:advance|upfront|deposit)(?:\s*,\s*balance\s+[^%]+)?$/i);
  if (!match) return null;
  const bp = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  if (bp > 10000) return null;
  return Number((BigInt(total) * BigInt(bp) + 5000n) / 10000n);
}

export function analyzeMail(body: string) {
  const text = body.replace(/\r/g, "").trim();
  const heads = [...text.matchAll(heading)];
  const intro = text.slice(0, heads[0]?.index ?? text.length);
  const request = [...intro.matchAll(/^[ \t]*[-*•]\s*([\d,]+)\s+([^,\n]+)/gm)]
    .map(m => ({ quantity: parseQuantity(m[1]!), name: m[2]!.trim() }));
  const due = intro.match(/(?:delivery|deliver)[^\n:]{0,90}?\bby\s+([^\n:]+)/i)?.[1]?.trim();
  const offers = heads.map((head, i) => {
    const source = text.slice(head.index! + head[0].length, heads[i+1]?.index).trim();
    const [main = "", alternative] = source.split(/\balternative\s*:/i);
    const clauses = main.split(/[;\n]|\.\s+/).map(s => s.trim()).filter(Boolean);
    const items = clauses.map(lineItem).filter(item => item !== null);
    const basis = taxBasis(main) ?? taxBasis(intro);
    const freightLine = clauses.find(s => /^(?:freight|shipping|transport)\b/i.test(s)) ?? "";
    const freight = /^(?:freight|shipping|transport)\s*(?:is\s*)?(?:included|free|waived)\b/i.test(freightLine)
      ? 0 : amount(freightLine);
    const stated = amount(clauses.find(s => /^(?:sub\s*total|grand total|total|quoted on)\b/i.test(s)) ?? "");
    const payment = main.match(/payment(?: terms)?\s*[:–-]\s*(.+?)(?=\.(?:\s|$)|;|\n|$)/i)?.[1]?.trim();
    const validity = main.match(/valid (?:through|until|till)\s+([^\n.;]+)/i)?.[1]?.trim();
    const delivery = clauses.filter(s => /dispatch|transit|shipment|lead time|\bdelivery in\b|business days|calendar days/i.test(s)
      && !/^payment/i.test(s)).join(". ");
    const risks: string[] = [];
    if (!request.length) risks.push("Confirm requested quantities and specifications.");
    const used = new Set<number>();
    for (const wanted of request) {
      const words = key(wanted.name);
      const matches = items.filter(item => key(item.name).length && key(item.name).every(w => words.includes(w)));
      const line = matches[0];
      if (matches.length !== 1 || !line || used.has(items.indexOf(line))) {
        risks.push("Confirm availability and price for " + wanted.name + ".");
        continue;
      }
      used.add(items.indexOf(line));
      if (line.quantity !== wanted.quantity || (line.minimum ?? 0) > (wanted.quantity ?? 0))
        risks.push("Request a price for " + wanted.quantity + " " + wanted.name + " at the required quantity.");
    }
    if (items.length !== used.size || !items.length || items.some(item => !item.total))
      risks.push("Check unmatched line items and quantities.");
    if (freight === null) risks.push("Confirm freight and the delivered total.");
    if (!basis) risks.push("Confirm the GST basis.");
    const goods = items.reduce((sum, item) => sum + (item.total ?? 0), 0);
    const computed = items.length && items.every(item => item.total) && Number.isSafeInteger(goods + (freight ?? 0))
      ? goods + (freight ?? 0) : null;
    if (stated === null || computed !== stated) risks.push("Reconcile the stated subtotal with the line items and freight.");
    if (/\b(?:unavailable|out of stock|not available)\b/i.test(main) && !risks.length) risks.push("Confirm stock for the complete order.");
    const comparable = risks.length === 0;
    if (!delivery || /transit time not specified|dispatch/i.test(delivery)) risks.push("Confirm the arrival date, including transit.");
    if (!payment) risks.push("Request payment terms.");
    if (alternative) risks.push("Keep alternative specifications separate until approved.");
    const advance = comparable && computed !== null ? advanceEstimate(payment, computed) : null;
    const highAdvance = advance !== null && computed !== null && advance >= Math.ceil(computed / 2);
    const priority = freight === null ? "freight" : !comparable ? "price" :
      highAdvance ? "credit" : !delivery ? "delivery" : "price";
    const action = !comparable ? risks[0]! : highAdvance
      ? "Negotiate a lower advance and a balance due after receipt."
      : "Request a lower delivered price while retaining the quoted payment terms.";
    return { name: head[1]!.trim(), ref: head[2]?.trim(), source, items, payment, delivery, validity,
      alternative: alternative?.trim(), risks, advance, freight, stated, computed, basis, comparable, action, priority };
  });
  const eligible = offers.filter(offer => offer.comparable);
  const ranked = new Set(eligible.map(o => o.basis)).size === 1
    ? eligible.sort((a,b) => a.computed! - b.computed!) : [];
  const gap = ranked.length > 1 ? ranked[1]!.computed! - ranked[0]!.computed! : null;
  const first = ranked[0], second = ranked[1];
  const advanceGap = first?.advance != null && second?.advance != null ? first.advance - second.advance : null;
  return { offers, ranked, due, request, gap, advanceGap, difference: gap === null ? null : formatINR(gap),
    single: heads.length ? null : parseQuote(text, 1) };
}

export function offerFollowUp(offer: ReturnType<typeof analyzeMail>["offers"][number], due?: string) {
  const reference = offer.ref && /^[a-z0-9_./-]{1,48}$/i.test(offer.ref) ? " " + offer.ref : "";
  const lines = ["Hello, thank you for your quotation" + reference + "."];
  if (!offer.comparable) {
    lines.push("Could you send a revised quote covering the full request?");
    for (const risk of offer.risks) {
      if (risk.startsWith("Request a price for ")) lines.push(risk.replace("Request a price for ", "Please quote ").replace(" at the required quantity.", "."));
      if (risk.startsWith("Confirm availability")) lines.push("Please " + risk.replace("Confirm", "confirm"));
    }
    if (offer.freight === null) lines.push("Please confirm freight separately and the delivered total.");
    lines.push("Please include a line-by-line breakdown, GST and payment terms.");
  } else if (offer.priority === "credit") {
    lines.push("Could you reduce the advance and allow the balance to be paid after receipt? Please confirm the revised payment schedule and your best delivered price.");
  } else {
    lines.push("Could you improve the delivered price while keeping the same quantities and payment terms?");
  }
  if (offer.alternative) lines.push("Please quote the original specification separately from any alternative.");
  lines.push(due ? "Can you confirm arrival by " + due + "?" : "Please confirm the expected arrival date.");
  return lines.join("\n\n");
}

import { comparableUnit } from "./requirement-parser";
import { parseQuote } from "./quote-parser";
import { parseRupeesToPaise } from "./money";
import { parseCreditDays } from "./negotiation";

// Only explicit unit prices are safe suggestions. A total can already include tax and freight.
export function revisionDraft(body: string, quantity: number, unit: string) {
  const text = body.replace(/\s+/g, " ");
  const parsed = parseQuote(text, quantity);
  const prices = [...text.matchAll(/(\bunit (?:price|rate)\s*[:=-]?\s*(?:₹|rs\.?|inr)?|₹|rs\.?|inr)\s*(\d[\d,]*(?:\.\d{1,2})?)(?!\d|\.\d)\s*(?:(?:\/|per\b)\s*([a-z]+))?/gi)]
    .filter(match => match[3] || /^unit/i.test(match[1] ?? ""));
  const price = prices.length === 1 ? prices[0] : undefined;
  const conflictingUnit = price?.[3] && comparableUnit(price[3]) !== comparableUnit(unit) ? price[3] : null;
  const freeFreight = /\b(?:free (?:freight|shipping)|(?:freight|shipping|transport) (?:is )?(?:waived|included|free))\b/i.test(text);
  return {
    conflictingUnit,
    unitPricePaise: price?.[2] && !conflictingUnit ? parseRupeesToPaise(price[2]) : null,
    transportPaise: freeFreight ? 0 : parsed.transportPaise || null,
    packagingPaise: parsed.packagingPaise || null,
    otherPaise: parsed.otherPaise || null,
    deliveryDays: parsed.deliveryDays,
    paymentTerms: parsed.paymentTerms,
    creditDays: parseCreditDays(parsed.paymentTerms),
    moq: parsed.moq,
  };
}

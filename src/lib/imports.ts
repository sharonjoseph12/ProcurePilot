import { z } from "zod";
import { normalizeProductKey, parseRupeesToPaise } from "./money";
import { todayIST } from "./format";

export const priceRows = z.array(z.object({
  product: z.string().trim().min(1).max(160).refine(v => !!normalizeProductKey(v)),
  supplier: z.string().trim().min(1).max(160),
  unit: z.string().trim().min(1).max(30).toLowerCase(),
  date: z.iso.date().refine(d => d <= todayIST()),
  price: z.string().trim().regex(/^\d{1,10}(?:\.\d{1,2})?$/).refine(v => (parseRupeesToPaise(v) ?? 0) > 0),
})).min(1).max(500);
export type PriceRow = z.infer<typeof priceRows>[number];

export function parseSheet(rows: unknown[][]): PriceRow[] {
  const [head, ...data] = rows;
  const labels = head?.map(c => String(c).trim().toLowerCase());
  const names = ["date", "product", "supplier", "unit", "price"];
  if (!labels || names.some(key => labels.filter(x => x === key).length !== 1))
    throw new Error("Use the five headers shown in the template.");
  if (!data.length || data.length > 500) throw new Error("Choose 1–500 price rows.");
  const values = data.map(row => Object.fromEntries(names.map(key => {
    const value = row[labels.indexOf(key)];
    return [key, value instanceof Date ? value.toISOString().slice(0,10) : String(value ?? "").trim()];
  })));
  const result = priceRows.safeParse(values);
  if (!result.success) {
    const [row, field] = result.error.issues[0]!.path;
    throw new Error(`Check ${String(field)} on row ${Number(row)+2}. Use YYYY-MM-DD and positive INR prices with up to two decimals.`);
  }
  return result.data;
}

export function chatMessages(text: string) {
  const messages: { sender: string; stamp: string; body: string }[] = [];
  let current: typeof messages[number] | undefined;
  for (const line of text.replace(/[\u200e\u200f\ufeff]/g, "").split(/\r?\n/)) {
    const match = line.match(/^\[?(\d{1,4}[./-]\d{1,2}[./-]\d{1,4},?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?m\.?)?)\]?\s+(?:-\s+)?(.*)$/i);
    if (!match) {
      if (current) current.body += "\n" + line;
      continue;
    }
    current = undefined;
    const content = match[2]!.match(/^([^:]{1,120}):\s+(.+)$/);
    if (!content || /<media omitted>|^.+\(file attached\)|^<attached:/i.test(content[2]!)) continue;
    current = { stamp: match[1]!, sender: content[1]!, body: content[2]! };
    messages.push(current);
  }
  return messages.reverse();
}

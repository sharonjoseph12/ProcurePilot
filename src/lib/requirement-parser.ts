import { addDays, todayIST } from "./format";
import { normalizeProductKey, parseQuantity, parseRupeesToPaise } from "./money";

export type ParsedRequirement = {
  title: string;
  productName: string;
  productKey: string;
  specs: string;
  quantity: number | null;
  unit: string;
  targetUnitPaise: number | null;
  deliveryBy: string | null;
  deliveryLocation: string;
  qualityNotes: string;
  warnings: string[];
};

const UNITS: Array<[RegExp, string]> = [
  [/^(?:pcs?|pieces?|units?|nos?\.?)$/i, "pcs"],
  [/^(?:kgs?|kilograms?)$/i, "kg"],
  [/^(?:tons?|tonnes?|mt)$/i, "t"],
  [/^(?:metres?|meters?|mtrs?|m)$/i, "m"],
  [/^(?:boxes?|cartons?)$/i, "box"],
  [/^(?:rolls?)$/i, "roll"],
  [/^(?:bags?|sacks?)$/i, "bag"],
  [/^(?:litres?|liters?|ltrs?)$/i, "l"],
  [/^(?:sets?)$/i, "set"],
  [/^(?:dozens?|dozs?)$/i, "dozen"],
];

const UNIT_WORDS =
  "pcs?|pieces?|units?|nos\\.?|kgs?|kilograms?|tons?|tonnes?|mt|metres?|meters?|mtrs?|m|boxes?|cartons?|rolls?|bags?|sacks?|litres?|liters?|ltrs?|sets?|dozens?|dozs?";

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

export function comparableUnit(raw: string): string {
  const clean = raw.trim().toLowerCase().replace(/\.$/, "");
  return UNITS.find(([pattern]) => pattern.test(clean))?.[1] ?? clean;
}

function normalizeUnit(raw: string | undefined): string {
  if (!raw) return "pcs";
  const clean = raw.trim().replace(/\.$/, "");
  return UNITS.find(([pattern]) => pattern.test(clean))?.[1] ?? "pcs";
}

function isoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date.toISOString().slice(0, 10);
}

function parseDeliveryDate(text: string, today: string): string | null {
  const relative =
    text.match(/\b(?:within|in|inside)\s+(\d{1,3})\s*(?:working\s+)?days?\b/i) ??
    text.match(/\b(\d{1,3})[\s-]*(?:working\s+)?days?\s+(?:delivery|lead\s*time)\b/i);
  if (relative?.[1]) return addDays(today, Number(relative[1]));

  const iso = text.match(
    /\b(?:by|before|on|delivery\s+by|deliver\s+by)\s+(\d{4})-(\d{2})-(\d{2})\b/i,
  );
  if (iso?.[1] && iso[2] && iso[3]) return isoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const numeric = text.match(
    /\b(?:by|before|on|delivery\s+by|deliver\s+by)\s+(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})\b/i,
  );
  if (numeric?.[1] && numeric[2] && numeric[3]) {
    return isoDate(Number(numeric[3]), Number(numeric[2]), Number(numeric[1]));
  }

  const named = text.match(
    /\b(?:by|before|on|delivery\s+by|deliver\s+by)\s+(\d{1,2})\s+([a-z]{3,9})\.?\s*(\d{4})?\b/i,
  );
  if (named?.[1] && named[2]) {
    const month = MONTHS[named[2].slice(0, 3).toLowerCase()];
    if (month) {
      const year = named[3] ? Number(named[3]) : Number(today.slice(0, 4));
      const candidate = isoDate(year, month, Number(named[1]));
      if (candidate && candidate >= today) return candidate;
      if (!named[3]) return isoDate(year + 1, month, Number(named[1]));
      return candidate;
    }
  }

  return null;
}

function parseTargetPrice(text: string): number | null {
  const currency = /(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/gi;
  const matches = [...text.matchAll(currency)];
  if (matches.length === 0) return null;

  const preferred = matches.find((match) => {
    const start = Math.max(0, (match.index ?? 0) - 45);
    return /\b(?:target|budget|landed|max(?:imum)?|expected)\b/i.test(
      text.slice(start, match.index ?? 0),
    );
  });

  return parseRupeesToPaise((preferred ?? matches[0])?.[0] ?? "");
}

function parseProduct(text: string): { productName: string; specs: string } {
  const normalized = text.replace(/\s+/g, " ").trim();
  const afterLead = normalized
    .replace(
      /^\s*(?:please\s+)?(?:i|we)\s+(?:need|want|require|would\s+like|are\s+looking\s+for)\s+/i,
      "",
    )
    .replace(/^\s*(?:please\s+)?(?:need|buy|purchase|order|source|require)\s+/i, "")
    .replace(/\b(?:about|around|approximately|approx\.?)\s+/gi, "");

  const head = afterLead.split(/[,;\n]|\.(?!\d)|\bwith\s+/i)[0] ?? "";
  const productName = head
    .replace(new RegExp(`^[\\d,.]+\\s*(?:${UNIT_WORDS})?\\s*`, "i"), "")
    .replace(/^(?:of|some|the)\s+/i, "")
    .replace(/\s+(?:by|before|delivery)\b.*$/i, "")
    .replace(/\b(?:for|at)\s+(?:₹|rs\.?|inr).*$/i, "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 120);

  const specSection = (afterLead.split(/[,;\n]|\.(?!\d)/).slice(1).join(", ") ?? "").split(
    /\b(?:with\s+)?delivery\b|\btarget\b|\bbudget\b|\bmy\s+/i,
  )[0] ?? "";

  const clauses = specSection
    .split(/,\s*|\s+and\s+/i)
    .map((clause) => clause.trim())
    .filter(
      (clause) =>
        clause.length > 0 &&
        clause.length < 80 &&
        !/\b(?:deliver|target|budget|price|cost|within|days?|quantity|qty|need|buy)\b/i.test(
          clause,
        ),
    );

  const gsm = normalized.match(/\b\d{2,4}\s*gsm\b/i)?.[0];
  const neck = normalized.match(/\b(?:round|v|crew|polo|collared)\s*neck\b/i)?.[0];
  const extras = [gsm, neck]
    .filter((value): value is string => Boolean(value))
    .map((value) => value.replace(/\s+/g, " ").trim());

  const specs = [...new Set([...clauses, ...extras])].join(", ").slice(0, 400);
  return { productName, specs };
}

/**
 * Deterministic extraction for Indian MSME purchase language.
 * The UI always shows the result for confirmation before saving.
 */
export function parseRequirement(
  text: string,
  today: string = todayIST(),
): ParsedRequirement {
  // Remove digit-group separators so "2,000" is not split as a clause boundary.
  const cleaned = text.replace(/(?<=\d),(?=\d)/g, "").replace(/\s+/g, " ").trim();
  const warnings: string[] = [];

  let quantity: number | null = null;
  let unit = "pcs";
  const explicit = cleaned.match(new RegExp(`(\\d[\\d,.]*)\\s*(${UNIT_WORDS})\\b`, "i"));
  if (explicit?.[1]) {
    unit = normalizeUnit(explicit[2]);
    const raw = explicit[1].replace(/,/g, "");
    if (unit === "t" && /^\d+\.\d+$/.test(raw)) {
      quantity = Math.round(Number(raw) * 1000);
      unit = "kg";
    } else {
      quantity = parseQuantity(explicit[1]);
    }
  }
  if (quantity === null) {
    const afterVerb = cleaned.match(
      /\b(?:need|buy|purchase|order|require|source)\s+(?:about\s+|around\s+|approx\.?\s+)?(\d[\d,]*)\b/i,
    );
    if (afterVerb?.[1]) quantity = parseQuantity(afterVerb[1]);
  }
  if (quantity === null) {
    const candidate = [...cleaned.matchAll(/(\d[\d,]*)\b/g)].find((match) => {
      const next = cleaned.slice(
        (match.index ?? 0) + match[0].length,
        (match.index ?? 0) + match[0].length + 12,
      );
      return (
        !/^\s*(?:gsm|days?|mm|cm|inch|size|years?|yrs?)\b/i.test(next) &&
        !/^\s*(?:%|₹|rs\.?|inr)/i.test(next)
      );
    });
    if (candidate?.[1]) quantity = parseQuantity(candidate[1]);
  }
  if (quantity === null) warnings.push("Quantity was not detected. Add the amount you need.");

  const targetUnitPaise = parseTargetPrice(cleaned);
  if (targetUnitPaise === null) warnings.push("No target price was detected. This is optional.");

  const deliveryBy = parseDeliveryDate(cleaned, today);
  if (deliveryBy === null) warnings.push("No delivery date was detected. This is optional.");

  const locationMatch = cleaned.match(
    /\b(?:deliver(?:y)?\s+(?:to|at)|ship(?:ping)?\s+to|delivery\s+location|location)\s*[:\-]?\s*([^.;\n]+)/i,
  );
  const deliveryLocation = (locationMatch?.[1] ?? "")
    .replace(/\b(?:within|by|before|on)\b.*$/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);

  const qualityMatches = [
    ...cleaned.matchAll(
      /\b(?:quality|grade|defect|tolerance|certification|inspection|test(?:ing)?)[^.;\n]*/gi,
    ),
  ];
  const qualityNotes = [...new Set(qualityMatches.map((match) => match[0].trim()))]
    .join("; ")
    .slice(0, 400);

  const { productName, specs } = parseProduct(cleaned);
  const safeProductName = productName || "Untitled requirement";
  if (!productName) warnings.push("Product name was not detected. Please name the item.");

  const title = `${safeProductName}${quantity ? ` — ${quantity.toLocaleString("en-IN")} ${unit}` : ""}`.slice(
    0,
    120,
  );

  return {
    title,
    productName: safeProductName,
    productKey: normalizeProductKey(safeProductName),
    specs,
    quantity,
    unit,
    targetUnitPaise,
    deliveryBy,
    deliveryLocation,
    qualityNotes,
    warnings,
  };
}

/**
 * Money is always integer paise. Nothing in this module uses floating point
 * arithmetic for a stored amount.
 */

export type Paise = number;

const CURRENCY_PREFIX = /^(?:₹|rs\.?|inr)\s*/i;

/** Half-up rounding for non-negative integer ratios. */
export function roundHalfUp(numerator: number, denominator: number): number {
  if (denominator <= 0) throw new Error("denominator must be positive");
  return Math.floor((numerator * 2 + denominator) / (2 * denominator));
}

/**
 * Parses a user-entered rupee amount into paise.
 * Accepts "₹1,23,456.78", "Rs. 280", "280.5", "1.5 lakh", "2 crore".
 */
export function parseRupeesToPaise(input: string): Paise | null {
  let value = input.trim().toLowerCase().replace(CURRENCY_PREFIX, "").replace(/,/g, "");
  if (!value) return null;

  let multiplier = 1;
  if (/\blakhs?\b|\blacs?\b/.test(value)) multiplier = 100_000;
  else if (/\bcrores?\b/.test(value)) multiplier = 10_000_000;
  value = value.replace(/\b(?:lakhs?|lacs?|crores?)\b/g, "").trim();

  if (!/^\d+(?:\.\d{1,4})?$/.test(value)) return null;

  const [whole = "0", fraction = ""] = value.split(".");
  const paise = Number(whole) * 100 + roundHalfUp(Number(fraction.padEnd(4, "0")), 100);
  const total = paise * multiplier;
  return Number.isSafeInteger(total) ? total : null;
}

/** Parses a quantity such as "2,000", "1.5", "2000 pcs". */
export function parseQuantity(input: string): number | null {
  const cleaned = input.trim().replace(/,/g, "").replace(/\s*(?:pcs?|pieces?|units?|kg|kgs|tons?|boxes?|rolls?|bags?|litres?|liters?|metres?|meters?|m|sets?|dozens?)\s*$/i, "");
  if (!/^\d+$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

/** Parses a percentage such as "18", "18%", "5.5%" into basis points. */
export function parsePercentToBp(input: string): number | null {
  const cleaned = input.trim().replace(/%/g, "");
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  return Math.round(Number(cleaned) * 100);
}

export function normalizeProductKey(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      if (word.endsWith("ss")) return word;
      if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
      if (word.length > 4 && /(?:s|x|z|ch|sh)es$/.test(word)) return word.slice(0, -2);
      if (word.length > 3 && word.endsWith("s")) return word.slice(0, -1);
      return word;
    })
    .join(" ");
}

export type LandedCostInput = {
  unitPricePaise: Paise;
  quantity: number;
  gstRateBp: number;
  gstIncluded: boolean;
  transportPaise: Paise;
  packagingPaise: Paise;
  otherPaise: Paise;
};

export type LandedCost = {
  basePaise: Paise;
  gstPaise: Paise;
  landedTotalPaise: Paise;
  landedUnitPaise: Paise;
};

/**
 * Landed cost invariant (see specs/001-procurement-core/data-model.md).
 * Freight, packaging, and other charges are totals, never per unit.
 */
export function computeLandedCost(input: LandedCostInput): LandedCost {
  const { unitPricePaise, quantity, gstRateBp, gstIncluded } = input;
  if (!Number.isSafeInteger(unitPricePaise) || unitPricePaise < 0) {
    throw new Error("unit price must be a non-negative integer in paise");
  }
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    throw new Error("quantity must be a positive integer");
  }
  if (!Number.isInteger(gstRateBp) || gstRateBp < 0 || gstRateBp > 2800) {
    throw new Error("GST rate must be between 0 and 28 percent");
  }

  const base = unitPricePaise * quantity;
  const gst = gstIncluded
    ? base - roundHalfUp(base * 10_000, 10_000 + gstRateBp)
    : roundHalfUp(base * gstRateBp, 10_000);
  const extras = input.transportPaise + input.packagingPaise + input.otherPaise;
  const total = base + (gstIncluded ? 0 : gst) + extras;

  return {
    basePaise: base,
    gstPaise: gst,
    landedTotalPaise: total,
    landedUnitPaise: roundHalfUp(total, quantity),
  };
}

import { addDays, todayIST } from "./format";
import { parsePercentToBp, parseQuantity, parseRupeesToPaise } from "./money";

export type ParsedQuote = {
  unitPricePaise: number | null;
  gstRateBp: number;
  gstIncluded: boolean;
  transportPaise: number;
  packagingPaise: number;
  otherPaise: number;
  deliveryDays: number | null;
  paymentTerms: string;
  moq: number | null;
  validity: string | null;
  specsNote: string;
  warnings: string[];
};

const AMOUNT = "(?:₹|rs\\.?|inr)?\\s*([\\d,]+(?:\\.\\d{1,2})?)";

function amountAfter(text: string, labels: string): number {
  const pattern = new RegExp(
    `(?:${labels})\\s*(?:charges?)?\\s*(?:[:=\\-]|is|of)?\\s*(?:₹|rs\\.?|inr)?\\s*([\\d,]+(?:\\.\\d{1,2})?)(?!\\s*%)`,
    "i",
  );
  const match = text.match(pattern);
  return parseRupeesToPaise(match?.[1] ?? "") ?? 0;
}

function amountBefore(text: string, labels: string): number {
  const pattern = new RegExp(
    `(?:₹|rs\\.?|inr)\\s*([\\d,]+(?:\\.\\d{1,2})?)\\s*(?:for\\s+)?(?:${labels})`,
    "i",
  );
  const match = text.match(pattern);
  return parseRupeesToPaise(match?.[1] ?? "") ?? 0;
}

function parseValidity(text: string, today: string): string | null {
  const days = text.match(/\bvalid(?:ity)?\s*(?:for|upto|up\s+to)?\s*(\d{1,3})\s*days?\b/i);
  if (days?.[1]) return addDays(today, Number(days[1]));

  const date = text.match(
    /\bvalid(?:ity)?\s*(?:till|until|upto|up\s+to|on)?\s*(\d{4})-(\d{2})-(\d{2})\b/i,
  );
  if (date?.[1] && date[2] && date[3]) {
    return `${date[1]}-${date[2]}-${date[3]}`;
  }
  return null;
}

/**
 * Deterministic extraction from a pasted supplier message.
 * The result always pre-fills an editable form; nothing is saved directly.
 */
export function parseQuote(
  text: string,
  quantity: number,
  today: string = todayIST(),
): ParsedQuote {
  const cleaned = text.replace(/\s+/g, " ").trim()
    .replace(/(\d[\d,]*(?:\.\d{1,2})?)\s+rupees?\b/gi, "₹$1")
    .replace(/(\d+(?:\.\d{1,2})?)\s+percent\b/gi, "$1%");
  const warnings: string[] = [];

  const totalMatch = cleaned.match(
    new RegExp(`\\btotal\\s*(?:amount|price|value)?\\s*[:\\-]?\\s*${AMOUNT}`, "i"),
  );
  const totalPaise = totalMatch?.[1] ? parseRupeesToPaise(totalMatch[1]) : null;

  const currencyMatches = [...cleaned.matchAll(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/gi)];
  const firstCurrency = currencyMatches[0]?.[1]
    ? parseRupeesToPaise(currencyMatches[0][1])
    : null;

  let unitPricePaise: number | null = null;
  if (totalPaise !== null && quantity > 0) {
    unitPricePaise = Math.round(totalPaise / quantity);
  } else if (firstCurrency !== null) {
    unitPricePaise = firstCurrency;
  }
  if (unitPricePaise === null) {
    warnings.push("No price was detected. Enter the unit price.");
  }

  const transportPaise = Math.max(
    amountAfter(cleaned, "transport(?:ation)?|freight|shipping|delivery\\s+charges?"),
    amountBefore(cleaned, "transport(?:ation)?|freight|shipping"),
  );
  const packagingPaise = Math.max(
    amountAfter(cleaned, "packaging|packing"),
    amountBefore(cleaned, "packaging|packing"),
  );
  const otherPaise = Math.max(
    amountAfter(cleaned, "other\\s+charges?|loading|insurance|octroi"),
    amountBefore(cleaned, "other\\s+charges?|loading|insurance|octroi"),
  );

  const gstRateMatch = cleaned.match(/(\d+(?:\.\d{1,2})?)\s*%\s*(?:gst|igst|cgst|sgst)/i) ??
    cleaned.match(/(?:gst|igst)\s*@?\s*(\d+(?:\.\d{1,2})?)\s*%/i);
  const mentionsGst = /\bgst\b/i.test(cleaned);
  let gstRateBp = gstRateMatch?.[1] ? (parsePercentToBp(gstRateMatch[1]) ?? 0) : 0;
  if (mentionsGst && gstRateBp === 0) {
    gstRateBp = 1800;
    warnings.push("GST rate was not stated; 18% is assumed. Confirm before saving.");
  }
  if (!mentionsGst) {
    warnings.push("No GST was mentioned. Confirm whether tax applies.");
  }

  const gstIncluded =
    /\b(?:gst|igst)\s*(?:is\s*)?(?:included|inclusive)\b/i.test(cleaned) ||
    /\b(?:gst|igst)\b[^.]{0,20}\b(?:included|inclusive)\b/i.test(cleaned) ||
    /\b(?:inclusive|including)\s+of\s+(?:gst|igst|taxes)\b/i.test(cleaned) ||
    /\b(?:inclusive|including)\b[^.]{0,40}\b(?:gst|igst)\b/i.test(cleaned);
  const gstExtra =
    /\b(?:gst|igst)\s*(?:is\s*)?(?:extra|additional|excluded)\b/i.test(cleaned) ||
    /\+\s*(?:gst|igst)\b/i.test(cleaned);

  const delivery =
    cleaned.match(/\b(?:within|in)\s+(\d{1,3})\s*(?:working\s+)?days?\b/i) ??
    cleaned.match(/\b(\d{1,3})[\s-]*(?:working\s+)?days?\s+(?:delivery|lead\s*time)\b/i);

  const paymentMatch = cleaned.match(
    /\b(?:payment\s+terms?|terms?)\s*[:\-]?\s*([^.,;\n]+)/i,
  );
  const credit = cleaned.match(/\b(\d{1,3})\s*days?\s*credit\b/i);
  const advance = /\badvance\b/i.test(cleaned) ? "Advance payment" : "";
  const paymentTerms = (paymentMatch?.[1] ?? credit?.[0] ?? advance).trim().slice(0, 160);

  const moqMatch = cleaned.match(
    /\b(?:moq|minimum\s+order(?:\s+quantity)?)\s*[:\-]?\s*(\d[\d,]*)\b/i,
  );

  const specs = [
    ...cleaned.matchAll(/\b\d{2,4}\s*gsm\b/gi),
    ...cleaned.matchAll(/\b(?:size|grade|material|make|brand|colour|color)\s*[:\-]?\s*[a-z0-9./ -]{1,30}/gi),
  ].map((match) => match[0].trim());

  return {
    unitPricePaise,
    gstRateBp,
    gstIncluded: gstIncluded && !gstExtra,
    transportPaise,
    packagingPaise,
    otherPaise,
    deliveryDays: delivery?.[1] ? Number(delivery[1]) : null,
    paymentTerms,
    moq: moqMatch?.[1] ? parseQuantity(moqMatch[1]) : null,
    validity: parseValidity(cleaned, today),
    specsNote: [...new Set(specs)].join(", ").slice(0, 300),
    warnings,
  };
}

export type OutreachChannel = "whatsapp" | "email" | "phone";

export function generateOutreachMessage(input: {
  orgName: string;
  buyerName: string;
  supplierName: string;
  channel: OutreachChannel;
  requirement: {
    productName: string;
    specs: string;
    quantity: number;
    unit: string;
    deliveryBy: string | null;
    deliveryLocation: string;
    qualityNotes: string;
  };
}): string {
  const { orgName, buyerName, supplierName, channel, requirement } = input;
  const specs = requirement.specs ? ` (${requirement.specs})` : "";
  const delivery = requirement.deliveryBy
    ? ` Required delivery by ${requirement.deliveryBy}${requirement.deliveryLocation ? ` to ${requirement.deliveryLocation}` : ""}.`
    : requirement.deliveryLocation
      ? ` Delivery to ${requirement.deliveryLocation}.`
      : "";
  const quality = requirement.qualityNotes ? ` Quality: ${requirement.qualityNotes}.` : "";

  if (channel === "phone") {
    return [
      `Call script — ${supplierName}`,
      "",
      `This is ${buyerName} from ${orgName}.`,
      `We need ${requirement.quantity.toLocaleString("en-IN")} ${requirement.unit} of ${requirement.productName}${specs}.${delivery}${quality}`,
      "Ask for: unit price, GST rate and treatment, freight, packaging, MOQ, payment terms, delivery timeline and quote validity.",
      "Do not disclose the buyer's target price.",
    ].join("\n");
  }

  if (channel === "email") {
    return [
      `Subject: Quotation request — ${requirement.quantity.toLocaleString("en-IN")} ${requirement.unit} ${requirement.productName}`,
      "",
      `Dear ${supplierName},`,
      "",
      `This is ${buyerName} from ${orgName}. We would like a quotation for ${requirement.quantity.toLocaleString("en-IN")} ${requirement.unit} of ${requirement.productName}${specs}.${delivery}${quality}`,
      "",
      "Please share your best landed price with GST rate and treatment, freight, packaging, MOQ, payment terms, delivery timeline and quote validity.",
      "",
      "Thank you,",
      buyerName,
      orgName,
    ].join("\n");
  }

  return [
    `Hello ${supplierName}, this is ${buyerName} from ${orgName}.`,
    "",
    `We need a quotation for ${requirement.quantity.toLocaleString("en-IN")} ${requirement.unit} of ${requirement.productName}${specs}.${delivery}${quality}`,
    "",
    "Please share your best landed price with GST, freight, packaging, MOQ, payment terms, delivery timeline and validity.",
    "",
    "Thank you.",
  ].join("\n");
}

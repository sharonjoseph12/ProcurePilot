import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { todayIST } from "./format";
import { parsePercentToBp, parseQuantity, parseRupeesToPaise } from "./money";

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

export const ALLOWED_UPLOAD_MIMES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

export type ParsedInvoice = {
  invoiceNumber: string;
  invoiceDate: string;
  invoicedQuantity: number | null;
  invoicedUnitPaise: number | null;
  invoicedTaxPaise: number;
  invoicedExtrasPaise: number;
  invoicedTotalPaise: number | null;
  warnings: string[];
};

export function sanitizeFileName(name: string): string {
  const base = path.basename(name || "document");
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^_+/, "");
  return cleaned.slice(0, 120) || "document";
}

export function inferMimeType(fileName: string, providedType?: string): string {
  const normalized = ((providedType ?? "").toLowerCase().split(";")[0] ?? "").trim();
  if (normalized === "image/jpg") return "image/jpeg";
  if (normalized && ALLOWED_UPLOAD_MIMES.has(normalized)) return normalized;

  const ext = path.extname(fileName).toLowerCase();
  if (ext === ".pdf") return "application/pdf";
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  return normalized;
}

export function validateUploadFile(input: {
  name: string;
  type: string;
  size: number;
}): { ok: true; mimeType: string; safeName: string } | { ok: false; error: string } {
  if (input.size <= 0) {
    return { ok: false, error: "Uploaded file is empty." };
  }
  if (input.size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: "File exceeds the 8 MB upload limit." };
  }
  const safeName = sanitizeFileName(input.name);
  const mimeType = inferMimeType(safeName, input.type);
  if (!ALLOWED_UPLOAD_MIMES.has(mimeType)) {
    return {
      ok: false,
      error: "Unsupported file type. Upload a PDF, PNG, JPEG, or WebP document.",
    };
  }
  return { ok: true, mimeType, safeName };
}

export function getUploadRootDir(): string {
  const configured = process.env.UPLOAD_DIR?.trim();
  if (configured) {
    return path.resolve(/*turbopackIgnore: true*/ configured);
  }
  return path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "uploads");
}

export function storeUploadFile(input: {
  orgId: string;
  docId: string;
  fileName: string;
  buffer: Buffer;
}): { storagePath: string; sha256: string } {
  const root = getUploadRootDir();
  const orgSafe = sanitizeFileName(input.orgId);
  const fileSafe = sanitizeFileName(input.fileName);
  const dir = path.resolve(root, orgSafe);
  if (!dir.startsWith(root + path.sep) && dir !== root) {
    throw new Error("Invalid upload directory path.");
  }
  fs.mkdirSync(dir, { recursive: true });
  const target = path.resolve(dir, `${sanitizeFileName(input.docId)}-${fileSafe}`);
  if (!target.startsWith(dir + path.sep)) {
    throw new Error("Invalid upload file path.");
  }
  fs.writeFileSync(target, input.buffer);
  const sha256 = createHash("sha256").update(input.buffer).digest("hex");
  return { storagePath: target, sha256 };
}

function decodePdfLiteralString(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch !== "\\") {
      out += ch;
      continue;
    }
    const next = raw[i + 1];
    if (next === undefined) break;
    i += 1;
    if (next === "n") out += "\n";
    else if (next === "r") out += "\r";
    else if (next === "t") out += "\t";
    else if (next === "b") out += "\b";
    else if (next === "f") out += "\f";
    else if (next === "\\" || next === "(" || next === ")") out += next;
    else if (next === "\n" || next === "\r") {
      if (next === "\r" && raw[i + 1] === "\n") i += 1;
    } else if (/[0-7]/.test(next)) {
      const octMatch = raw.slice(i, i + 3).match(/^[0-7]{1,3}/);
      if (octMatch) {
        out += String.fromCharCode(parseInt(octMatch[0], 8));
        i += octMatch[0].length - 1;
      }
    } else {
      out += next;
    }
  }
  return out;
}

function decodePdfHexString(hex: string): string {
  const clean = hex.replace(/\s+/g, "");
  if (!clean) return "";
  const padded = clean.length % 2 === 1 ? `${clean}0` : clean;
  // UTF-16BE BOM
  if (padded.toLowerCase().startsWith("feff") && padded.length >= 4) {
    let out = "";
    for (let i = 4; i + 3 < padded.length; i += 4) {
      const code = parseInt(padded.slice(i, i + 4), 16);
      if (code >= 32) out += String.fromCharCode(code);
    }
    return out;
  }
  let out = "";
  for (let i = 0; i + 1 < padded.length; i += 2) {
    const code = parseInt(padded.slice(i, i + 2), 16);
    if (code >= 32 || code === 9 || code === 10 || code === 13) {
      out += String.fromCharCode(code);
    }
  }
  return out;
}

function extractTextFromPdfContentStream(content: string): string[] {
  const lines: string[] = [];
  const btRegex = /BT\b([\s\S]*?)ET\b/g;
  for (const blockMatch of content.matchAll(btRegex)) {
    const block = blockMatch[1] ?? "";
    const parts: string[] = [];

    // Tokenize parenthesized literals (...), hex strings <...>, or line operators Td/TD/T*/Tm/'
    let i = 0;
    while (i < block.length) {
      const ch = block[i];
      if (ch === "(") {
        let depth = 1;
        let j = i + 1;
        let literal = "";
        while (j < block.length && depth > 0) {
          const c = block[j];
          if (c === "\\") {
            literal += c + (block[j + 1] ?? "");
            j += 2;
            continue;
          }
          if (c === "(") depth += 1;
          else if (c === ")") depth -= 1;
          if (depth > 0) literal += c;
          j += 1;
        }
        parts.push(decodePdfLiteralString(literal));
        i = j;
        continue;
      }
      if (ch === "<" && block[i + 1] !== "<") {
        const end = block.indexOf(">", i + 1);
        if (end !== -1) {
          parts.push(decodePdfHexString(block.slice(i + 1, end)));
          i = end + 1;
          continue;
        }
      }
      if (ch === "T" && (block[i + 1] === "*" || block[i + 1] === "d" || block[i + 1] === "D")) {
        if (parts.length > 0 && !parts[parts.length - 1]?.endsWith("\n")) {
          parts.push("\n");
        }
        i += 2;
        continue;
      }
      if (ch === "'") {
        parts.push("\n");
      }
      i += 1;
    }

    const joined = parts.join(" ").replace(/[ \t]+/g, " ").trim();
    if (joined) {
      for (const line of joined.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (trimmed) lines.push(trimmed);
      }
    }
  }
  return lines;
}

function tryInflatePdfStream(rawBytes: Buffer): string | null {
  // Trim leading/trailing CRLF around stream payload
  let start = 0;
  if (rawBytes[0] === 0x0d && rawBytes[1] === 0x0a) start = 2;
  else if (rawBytes[0] === 0x0a || rawBytes[0] === 0x0d) start = 1;
  let end = rawBytes.length;
  if (end > start && rawBytes[end - 1] === 0x0a) end -= 1;
  if (end > start && rawBytes[end - 1] === 0x0d) end -= 1;
  const slice = rawBytes.subarray(start, end);

  const maxOutputLength = 4 * 1024 * 1024;
  try {
    return zlib.inflateSync(slice, { maxOutputLength }).toString("latin1");
  } catch {
    try {
      return zlib.inflateRawSync(slice, { maxOutputLength }).toString("latin1");
    } catch {
      return null;
    }
  }
}

/**
 * Pure-Node text extraction for digital PDFs (raw and FlateDecode streams).
 * Returns empty string for scanned/image-only PDFs or unsupported encodings.
 */
export function extractTextFromPdfBuffer(buffer: Buffer): string {
  if (!buffer.subarray(0, 8).toString("latin1").includes("%PDF")) {
    return "";
  }

  const raw = buffer.toString("latin1");
  const lines: string[] = [];

  // 1. Inspect stream ... endstream sections (raw or FlateDecode)
  const streamRegex = /stream\r?\n([\s\S]*?)endstream/g;
  for (const match of raw.matchAll(streamRegex)) {
    const startOffset = (match.index ?? 0) + match[0].indexOf("\n") + 1;
    const bodyLen = Buffer.byteLength(match[1] ?? "", "latin1");
    const streamSlice = buffer.subarray(startOffset, startOffset + bodyLen);
    const lookback = raw.slice(Math.max(0, (match.index ?? 0) - 220), match.index ?? 0);
    const isFlate = /\/FlateDecode\b/.test(lookback);

    let decoded = isFlate ? tryInflatePdfStream(streamSlice) : null;
    if (!decoded && !isFlate) {
      decoded = streamSlice.toString("latin1");
    }
    if (!decoded && !isFlate) {
      decoded = tryInflatePdfStream(streamSlice);
    }
    if (decoded && decoded.includes("BT")) {
      lines.push(...extractTextFromPdfContentStream(decoded));
    }
  }

  // 2. Fallback: scan top-level uncompressed BT...ET outside stream keywords if none found
  if (lines.length === 0 && raw.includes("BT")) {
    lines.push(...extractTextFromPdfContentStream(raw));
  }

  // Deduplicate exact sequential lines and sanitize control chars
  const deduped: string[] = [];
  for (const line of lines) {
    const clean = line.replace(/[^\x20-\x7E₹\n]/g, " ").replace(/\s+/g, " ").trim();
    if (clean && deduped[deduped.length - 1] !== clean) {
      deduped.push(clean);
    }
  }
  return deduped.join("\n").slice(0, 25000);
}

function normalizeExtractedDate(raw: string): string | null {
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  const dmy = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  return null;
}

function sumMatchingAmounts(text: string, regex: RegExp): number {
  let total = 0;
  for (const match of text.matchAll(regex)) {
    const paise = parseRupeesToPaise(match[1] ?? "");
    if (paise && paise > 0) total += paise;
  }
  return total;
}

/**
 * Deterministic invoice field extraction from PDF or message text.
 * Always pre-fills an editable review form; nothing is persisted without buyer confirmation.
 */
export function parseInvoiceText(
  text: string,
  defaults?: { quantity?: number; unitPricePaise?: number },
  today: string = todayIST(),
): ParsedInvoice {
  const cleaned = text.replace(/\s+/g, " ").trim();
  const warnings: string[] = [];

  const invMatch = cleaned.match(
    /\b(?:(?:tax\s*)?invoice|bill|inv\.?)\s+(?:no\.?|number|#)\s*[:\-]?\s*(?=[A-Z0-9\-\/]*\d)([A-Z0-9][A-Z0-9\-\/]{1,31})\b/i,
  ) ?? cleaned.match(
    /\b(?:(?:tax\s*)?invoice|bill)\s*[:#]\s*(?=[A-Z0-9\-\/]*\d)([A-Z0-9][A-Z0-9\-\/]{1,31})\b/i,
  );
  const invoiceNumber = invMatch?.[1]?.trim() ?? "";
  if (!invoiceNumber) {
    warnings.push("Invoice number was not detected. Enter the exact supplier invoice number.");
  }

  const dateMatch = cleaned.match(
    /\b(?:invoice\s*date|dated?|bill\s*date)\s*[:\-]?\s*(\d{4}-\d{2}-\d{2}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4})\b/i,
  ) ?? cleaned.match(/\b(\d{4}-\d{2}-\d{2}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4})\b/);
  const normalizedDate = dateMatch?.[1] ? normalizeExtractedDate(dateMatch[1]) : null;
  const invoiceDate = normalizedDate ?? today;
  if (!normalizedDate) {
    warnings.push("Invoice date was not detected; defaulted to today.");
  }

  const qtyMatch =
    cleaned.match(
      /\b(?:invoiced?\s*)?(?:qty|quantity)\s*[:\-]?\s*([\d,]+)\b/i,
    ) ??
    cleaned.match(/\b([\d,]+)\s*(?:pcs|units|nos\.?|boxes|kg)\b/i);
  const parsedQty = qtyMatch?.[1] ? parseQuantity(qtyMatch[1]) : null;
  const invoicedQuantity = parsedQty ?? defaults?.quantity ?? null;
  if (parsedQty === null) {
    warnings.push("Invoiced quantity was not detected; check PO quantity before saving.");
  }

  const unitMatch = cleaned.match(
    /\b(?:unit\s*(?:price|rate)|rate\s*per\s*[a-z]+|unit\s*cost|rate)\s*[:\-]?\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)(?![\d.,]|\s*%)/i,
  );
  let invoicedUnitPaise = unitMatch?.[1] ? parseRupeesToPaise(unitMatch[1]) : null;

  // Tax extraction: prefer CGST+SGST sum when split, otherwise total GST/IGST/Tax line
  const cgstSgst = sumMatchingAmounts(
    cleaned,
    /\b(?:cgst|sgst)\s*(?:@\s*[\d.]+%?)?\s*[:\-]?\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/gi,
  );
  const gstOrTaxMatch = cleaned.match(
    /\b(?:total\s*)?(?:igst|gst|tax)\s*(?:amount|amt)?\s*(?:@\s*[\d.]+%?)?\s*[:\-]?\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i,
  );
  const singleTax = gstOrTaxMatch?.[1] ? (parseRupeesToPaise(gstOrTaxMatch[1]) ?? 0) : 0;
  const invoicedTaxPaise = cgstSgst > 0 ? cgstSgst : singleTax;

  const invoicedExtrasPaise = sumMatchingAmounts(
    cleaned,
    /\b(?:freight|transport(?:ation)?|shipping|packaging|packing|loading|other\s+charges?)\s*(?:charges?)?\s*[:\-]?\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/gi,
  );

  const totalMatch = cleaned.match(
    /\b(?:grand\s*total|invoice\s*total|total\s*(?:amount|payable|value)|net\s*payable)\s*[:\-]?\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i,
  );
  const invoicedTotalPaise = totalMatch?.[1] ? parseRupeesToPaise(totalMatch[1]) : null;

  if (
    invoicedUnitPaise === null &&
    invoicedTotalPaise !== null &&
    invoicedQuantity !== null &&
    invoicedQuantity > 0
  ) {
    const base = Math.max(0, invoicedTotalPaise - invoicedTaxPaise - invoicedExtrasPaise);
    invoicedUnitPaise = Math.round(base / invoicedQuantity);
    warnings.push("Unit rate derived from invoice total; confirm before saving.");
  }

  if (invoicedUnitPaise === null) {
    invoicedUnitPaise = defaults?.unitPricePaise ?? null;
    warnings.push("Unit price was not detected cleanly in the document.");
  }

  // Fallback GST calculation if percentage mentioned without amount
  if (invoicedTaxPaise === 0 && invoicedUnitPaise !== null && invoicedQuantity !== null) {
    const pctMatch = cleaned.match(/\b(\d+(?:\.\d{1,2})?)\s*%\s*(?:gst|igst)\b/i);
    const bp = pctMatch?.[1] ? parsePercentToBp(pctMatch[1]) : null;
    if (bp && bp > 0) {
      const subtotal = invoicedUnitPaise * invoicedQuantity;
      const derivedTax = Math.round((subtotal * bp) / 10000);
      warnings.push(`Tax rate (${pctMatch?.[1]}%) detected without tax amount; verify tax line.`);
      return {
        invoiceNumber,
        invoiceDate,
        invoicedQuantity,
        invoicedUnitPaise,
        invoicedTaxPaise: derivedTax,
        invoicedExtrasPaise,
        invoicedTotalPaise,
        warnings,
      };
    }
  }

  return {
    invoiceNumber,
    invoiceDate,
    invoicedQuantity,
    invoicedUnitPaise,
    invoicedTaxPaise,
    invoicedExtrasPaise,
    invoicedTotalPaise,
    warnings,
  };
}

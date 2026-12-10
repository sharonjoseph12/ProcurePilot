import { z } from "zod";
import { todayIST } from "./format";
import { parsePercentToBp, parseQuantity, parseRupeesToPaise } from "./money";
import type { ParsedInvoice } from "./document-extract";
import type { ParsedQuote } from "./quote-parser";

export type LlmProviderName = "gemini" | "openai";

export type LlmStatus = {
  configured: boolean;
  provider: LlmProviderName | null;
  model: string | null;
};

export function getLlmStatus(): LlmStatus {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    return {
      configured: true,
      provider: "gemini",
      model: process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash",
    };
  }
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey) {
    return {
      configured: true,
      provider: "openai",
      model: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
    };
  }
  return { configured: false, provider: null, model: null };
}

const optionalNumberOrString = z.union([z.number(), z.string(), z.null()]).optional();

const llmQuoteOutputSchema = z.object({
  unitPriceRupees: optionalNumberOrString,
  gstPercent: optionalNumberOrString,
  gstIncluded: z.boolean().nullable().optional(),
  transportRupees: optionalNumberOrString,
  packagingRupees: optionalNumberOrString,
  otherRupees: optionalNumberOrString,
  deliveryDays: z.union([z.number(), z.string(), z.null()]).optional(),
  paymentTerms: z.string().nullable().optional(),
  moq: z.union([z.number(), z.string(), z.null()]).optional(),
  validityDate: z.string().nullable().optional(),
  specsNote: z.string().nullable().optional(),
  extractedText: z.string().nullable().optional(),
  warnings: z.array(z.string()).optional(),
});

const llmInvoiceOutputSchema = z.object({
  invoiceNumber: z.string().nullable().optional(),
  invoiceDate: z.string().nullable().optional(),
  invoicedQuantity: z.union([z.number(), z.string(), z.null()]).optional(),
  invoicedUnitRupees: optionalNumberOrString,
  invoicedTaxRupees: optionalNumberOrString,
  invoicedExtrasRupees: optionalNumberOrString,
  invoicedTotalRupees: optionalNumberOrString,
  extractedText: z.string().nullable().optional(),
  warnings: z.array(z.string()).optional(),
});

function toPaise(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const raw = typeof value === "number" ? value.toFixed(2) : String(value);
  return parseRupeesToPaise(raw);
}

function toBp(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const raw = typeof value === "number" ? String(value) : value;
  return parsePercentToBp(raw);
}

function toPosInt(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? Math.round(value) : parseQuantity(String(value));
  return n !== null && Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

function stripJsonFence(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return fenced?.[1]?.trim() ?? trimmed;
}

async function callProviderJson(input: {
  systemPrompt: string;
  userPrompt: string;
  buffer?: Buffer;
  mimeType?: string;
}): Promise<{ ok: true; provider: LlmProviderName; json: unknown } | { ok: false; error: string }> {
  const status = getLlmStatus();
  if (!status.configured || !status.provider || !status.model) {
    return { ok: false, error: "No LLM API key is configured." };
  }

  try {
    if (status.provider === "gemini") {
      const apiKey = process.env.GEMINI_API_KEY!.trim();
      const parts: Array<Record<string, unknown>> = [{ text: `${input.systemPrompt}\n\n${input.userPrompt}` }];
      if (input.buffer && input.mimeType) {
        parts.push({
          inline_data: {
            mime_type: input.mimeType,
            data: input.buffer.toString("base64"),
          },
        });
      }
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(status.model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: "application/json",
            },
          }),
          signal: AbortSignal.timeout(20000),
        },
      );
      if (!res.ok) {
        return { ok: false, error: `Gemini request failed (${res.status}).` };
      }
      const payload = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = payload.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      if (!text) return { ok: false, error: "Gemini returned an empty response." };
      return { ok: true, provider: "gemini", json: JSON.parse(stripJsonFence(text)) };
    }

    const apiKey = process.env.OPENAI_API_KEY!.trim();
    const userContent: Array<Record<string, unknown>> = [{ type: "text", text: input.userPrompt }];
    if (input.buffer && input.mimeType && input.mimeType.startsWith("image/")) {
      userContent.push({
        type: "image_url",
        image_url: {
          url: `data:${input.mimeType};base64,${input.buffer.toString("base64")}`,
        },
      });
    }

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: status.model,
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: input.systemPrompt },
          { role: "user", content: userContent },
        ],
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) {
      return { ok: false, error: `OpenAI request failed (${res.status}).` };
    }
    const payload = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = payload.choices?.[0]?.message?.content ?? "";
    if (!text) return { ok: false, error: "OpenAI returned an empty response." };
    return { ok: true, provider: "openai", json: JSON.parse(stripJsonFence(text)) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "LLM extraction request failed.",
    };
  }
}

export async function extractQuoteWithLlm(input: {
  text: string;
  buffer?: Buffer;
  mimeType?: string;
  today?: string;
}): Promise<
  | { ok: true; provider: LlmProviderName; parsed: ParsedQuote; extractedText: string }
  | { ok: false; error: string }
> {
  const today = input.today ?? todayIST();
  const res = await callProviderJson({
    systemPrompt:
      "You extract structured Indian procurement quotation fields into strict JSON. " +
      "Return rupee figures as numbers in INR (not paise). Never invent numbers not supported by the source.",
    userPrompt:
      `Today is ${today}. Extract JSON keys: ` +
      `unitPriceRupees, gstPercent, gstIncluded (boolean), transportRupees, packagingRupees, otherRupees, ` +
      `deliveryDays (integer), paymentTerms, moq (integer), validityDate (YYYY-MM-DD), specsNote, extractedText, warnings (string array).\n\n` +
      `Source text:\n${input.text.slice(0, 12000)}`,
    buffer: input.buffer,
    mimeType: input.mimeType,
  });
  if (!res.ok) return res;

  const validated = llmQuoteOutputSchema.safeParse(res.json);
  if (!validated.success) {
    return { ok: false, error: "LLM quote output failed schema validation." };
  }
  const d = validated.data;
  const validity =
    d.validityDate && /^\d{4}-\d{2}-\d{2}$/.test(d.validityDate) ? d.validityDate : null;

  return {
    ok: true,
    provider: res.provider,
    extractedText: (d.extractedText || input.text).trim(),
    parsed: {
      unitPricePaise: toPaise(d.unitPriceRupees),
      gstRateBp: toBp(d.gstPercent) ?? 0,
      gstIncluded: Boolean(d.gstIncluded),
      transportPaise: toPaise(d.transportRupees) ?? 0,
      packagingPaise: toPaise(d.packagingRupees) ?? 0,
      otherPaise: toPaise(d.otherRupees) ?? 0,
      deliveryDays: toPosInt(d.deliveryDays),
      paymentTerms: (d.paymentTerms ?? "").trim().slice(0, 160),
      moq: toPosInt(d.moq),
      validity,
      specsNote: (d.specsNote ?? "").trim().slice(0, 300),
      warnings: [
        ...(d.warnings ?? []),
        "AI-assisted extraction: review all figures before saving.",
      ],
    },
  };
}

export async function extractInvoiceWithLlm(input: {
  text: string;
  buffer?: Buffer;
  mimeType?: string;
  today?: string;
}): Promise<
  | { ok: true; provider: LlmProviderName; parsed: ParsedInvoice; extractedText: string }
  | { ok: false; error: string }
> {
  const today = input.today ?? todayIST();
  const res = await callProviderJson({
    systemPrompt:
      "You extract structured Indian GST supplier invoice fields into strict JSON. " +
      "Return all money fields in INR rupees (not paise). Never fabricate invoice numbers or totals.",
    userPrompt:
      `Today is ${today}. Extract JSON keys: ` +
      `invoiceNumber, invoiceDate (YYYY-MM-DD), invoicedQuantity (integer), invoicedUnitRupees, ` +
      `invoicedTaxRupees, invoicedExtrasRupees, invoicedTotalRupees, extractedText, warnings (string array).\n\n` +
      `Source text:\n${input.text.slice(0, 12000)}`,
    buffer: input.buffer,
    mimeType: input.mimeType,
  });
  if (!res.ok) return res;

  const validated = llmInvoiceOutputSchema.safeParse(res.json);
  if (!validated.success) {
    return { ok: false, error: "LLM invoice output failed schema validation." };
  }
  const d = validated.data;
  const invoiceDate =
    d.invoiceDate && /^\d{4}-\d{2}-\d{2}$/.test(d.invoiceDate) ? d.invoiceDate : today;

  return {
    ok: true,
    provider: res.provider,
    extractedText: (d.extractedText || input.text).trim(),
    parsed: {
      invoiceNumber: (d.invoiceNumber ?? "").trim().slice(0, 60),
      invoiceDate,
      invoicedQuantity: toPosInt(d.invoicedQuantity),
      invoicedUnitPaise: toPaise(d.invoicedUnitRupees),
      invoicedTaxPaise: toPaise(d.invoicedTaxRupees) ?? 0,
      invoicedExtrasPaise: toPaise(d.invoicedExtrasRupees) ?? 0,
      invoicedTotalPaise: toPaise(d.invoicedTotalRupees),
      warnings: [
        ...(d.warnings ?? []),
        "AI-assisted extraction: verify invoice numbers and line amounts against the PDF/image.",
      ],
    },
  };
}

/**
 * Guardrail ensuring an LLM-rewritten message never accidentally reveals the buyer's
 * hidden walk-away ceiling price.
 */
export function containsForbiddenCeilingPrice(
  message: string,
  forbiddenMaxUnitPaise: number | null | undefined,
  allowedBaselineDraft: string,
): boolean {
  if (!forbiddenMaxUnitPaise || forbiddenMaxUnitPaise <= 0) return false;
  const rupeesFloat = forbiddenMaxUnitPaise / 100;
  const variants = new Set<string>([
    rupeesFloat.toFixed(2),
    Number.isInteger(rupeesFloat) ? String(rupeesFloat) : rupeesFloat.toFixed(2).replace(/\.00$/, ""),
    rupeesFloat.toLocaleString("en-IN", {
      minimumFractionDigits: forbiddenMaxUnitPaise % 100 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }),
  ]);

  const escapedBase = allowedBaselineDraft;
  for (const variant of variants) {
    if (!variant || escapedBase.includes(variant)) continue;
    const escaped = variant.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(^|[^0-9.])${escaped}([^0-9.]|$)`);
    if (regex.test(message)) {
      return true;
    }
  }
  return false;
}

export async function draftMessageWithLlm(input: {
  purpose: "outreach" | "counteroffer";
  deterministicDraft: string;
  forbiddenMaxUnitPaise?: number | null;
}): Promise<{ body: string; provider: LlmProviderName | "deterministic"; usedFallback: boolean }> {
  const status = getLlmStatus();
  if (!status.configured) {
    return { body: input.deterministicDraft, provider: "deterministic", usedFallback: false };
  }

  const res = await callProviderJson({
    systemPrompt:
      "Rewrite this supplier procurement message in crisp, polite Indian business English. " +
      "Keep every factual price, quantity, delivery date, and credit term exact. " +
      'Return JSON: { "message": "..." }.',
    userPrompt: `Purpose: ${input.purpose}\n\nOriginal draft:\n${input.deterministicDraft}`,
  });

  if (!res.ok) {
    return { body: input.deterministicDraft, provider: "deterministic", usedFallback: true };
  }
  const schema = z.object({ message: z.string().min(10).max(4000) });
  const parsed = schema.safeParse(res.json);
  if (!parsed.success) {
    return { body: input.deterministicDraft, provider: "deterministic", usedFallback: true };
  }
  if (
    containsForbiddenCeilingPrice(
      parsed.data.message,
      input.forbiddenMaxUnitPaise,
      input.deterministicDraft,
    )
  ) {
    return { body: input.deterministicDraft, provider: "deterministic", usedFallback: true };
  }

  return { body: parsed.data.message.trim(), provider: res.provider, usedFallback: false };
}

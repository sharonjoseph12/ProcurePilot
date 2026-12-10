import { createHmac } from "node:crypto";
import zlib from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  extractTextFromPdfBuffer,
  parseInvoiceText,
  validateUploadFile,
} from "../src/lib/document-extract";
import { containsForbiddenCeilingPrice, draftMessageWithLlm } from "../src/lib/llm";
import {
  normalizeInboundWebhookPayload,
  normalizePhoneNumber,
  readDeliveryNotice,
  verifyWhatsAppSignature,
} from "../src/lib/channels";

function buildMinimalPdf(streamContent: string, compress = false): Buffer {
  const payload = compress ? zlib.deflateSync(Buffer.from(streamContent, "latin1")) : Buffer.from(streamContent, "latin1");
  const filter = compress ? "/Filter /FlateDecode " : "";
  return Buffer.concat([
    Buffer.from(`%PDF-1.4\n1 0 obj\n<< /Length ${payload.length} ${filter}>>\nstream\n`, "latin1"),
    payload,
    Buffer.from("\nendstream\nendobj\n%%EOF\n", "latin1"),
  ]);
}

describe("document extraction", () => {
  it("extracts text from uncompressed PDF streams", () => {
    const pdf = buildMinimalPdf(
      "BT /F1 12 Tf 72 720 Td (Tax Quotation Ref QT-88) Tj T* (Unit Rate: Rs. 240.00 per pcs) Tj T* (18% GST extra, delivery within 7 days) Tj ET",
      false,
    );
    const extracted = extractTextFromPdfBuffer(pdf);
    expect(extracted).toContain("Tax Quotation Ref QT-88");
    expect(extracted).toContain("Rs. 240.00");
    expect(extracted).toContain("18% GST extra");
  });

  it("extracts text from FlateDecode compressed PDF streams", () => {
    const pdf = buildMinimalPdf(
      "BT /F1 11 Tf 72 720 Td (Invoice No: INV-2026-0091) Tj T* (Dated: 14/05/2026) Tj T* (Qty: 500) Tj T* (Unit Price: Rs 185.50) Tj ET",
      true,
    );
    const extracted = extractTextFromPdfBuffer(pdf);
    expect(extracted).toContain("INV-2026-0091");
    expect(extracted).toContain("185.50");
  });

  it("returns empty text for invalid or non-PDF buffers without throwing", () => {
    expect(extractTextFromPdfBuffer(Buffer.from("not a pdf file"))).toBe("");
  });

  it("validates upload MIME type and size limits", () => {
    expect(validateUploadFile({ name: "quote.pdf", type: "application/pdf", size: 1024 }).ok).toBe(true);
    expect(validateUploadFile({ name: "script.exe", type: "application/x-msdownload", size: 100 }).ok).toBe(false);
    expect(validateUploadFile({ name: "huge.pdf", type: "application/pdf", size: 10 * 1024 * 1024 }).ok).toBe(false);
  });

  it("parses Indian GST invoice fields with split CGST/SGST and extras into integer paise", () => {
    const text = [
      "TAX INVOICE",
      "Invoice No: INV-2026-0042",
      "Invoice Date: 12/05/2026",
      "Quantity: 500 pcs",
      "Unit Rate: Rs. 240.00",
      "CGST @ 9%: Rs. 10,800.00",
      "SGST @ 9%: Rs. 10,800.00",
      "Freight Charges: Rs. 1,500.00",
      "Grand Total: Rs. 1,43,100.00",
    ].join("\n");

    const parsed = parseInvoiceText(text, undefined, "2026-05-15");
    expect(parsed.invoiceNumber).toBe("INV-2026-0042");
    expect(parsed.invoiceDate).toBe("2026-05-12");
    expect(parsed.invoicedQuantity).toBe(500);
    expect(parsed.invoicedUnitPaise).toBe(24000);
    expect(parsed.invoicedTaxPaise).toBe(2160000);
    expect(parsed.invoicedExtrasPaise).toBe(150000);
    expect(parsed.invoicedTotalPaise).toBe(14310000);
  });

  it("derives unit rate from total when unit price line is missing", () => {
    const parsed = parseInvoiceText(
      "Invoice No: BILL-19\nInvoice Date: 2026-05-10\nQty: 100 pcs\nGST: Rs 1800\nGrand Total: Rs 11800",
      undefined,
      "2026-05-15",
    );
    expect(parsed.invoicedQuantity).toBe(100);
    expect(parsed.invoicedTaxPaise).toBe(180000);
    expect(parsed.invoicedUnitPaise).toBe(10000);
    expect(parsed.warnings.some((w) => w.includes("derived"))).toBe(true);
  });

  it("does not treat a GST percentage as a unit price", () => {
    const parsed = parseInvoiceText(
      "Invoice No: BILL-20\nInvoice Date: 2026-05-10\nQty: 100 pcs\nGST Rate: 18%\nGrand Total: Rs 11800",
      undefined,
      "2026-05-15",
    );
    expect(parsed.invoicedUnitPaise).not.toBe(1800);
  });
});

describe("llm guardrails", () => {
  it("blocks drafts leaking hidden walk-away ceiling prices", () => {
    const leaked = "We can go up to Rs 145.00 per unit on urgent delivery.";
    const baseline = "Our counteroffer is Rs 130.00 per unit.";
    expect(containsForbiddenCeilingPrice(leaked, 14500, baseline)).toBe(true);
    expect(containsForbiddenCeilingPrice(baseline, 14500, baseline)).toBe(false);
    expect(containsForbiddenCeilingPrice("We can do Rs 145.5 per unit.", 14550, baseline)).toBe(true);
    expect(containsForbiddenCeilingPrice("We can do Rs 145.500 per unit.", 14550, baseline)).toBe(true);
  });

  it("returns deterministic draft cleanly when no LLM key is configured", async () => {
    const baseline = "Counteroffer Rs 130.00 with 30 days credit.";
    const res = await draftMessageWithLlm({
      purpose: "counteroffer",
      deterministicDraft: baseline,
      forbiddenMaxUnitPaise: 14500,
    });
    expect(res.body).toBe(baseline);
    expect(res.provider).toBe("deterministic");
  });
});

describe("channels and webhooks", () => {
  it("normalizes Indian phone numbers to E.164 digits without +", () => {
    expect(normalizePhoneNumber("98765-43210")).toBe("919876543210");
    expect(normalizePhoneNumber("09876543210")).toBe("919876543210");
    expect(normalizePhoneNumber("+91 98765 43210")).toBe("919876543210");
    expect(normalizePhoneNumber("123")).toBe("");
  });

  it("verifies WhatsApp X-Hub-Signature-256 HMAC digests", () => {
    const body = JSON.stringify({ test: true });
    const secret = "super-secret";
    const sig = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
    expect(verifyWhatsAppSignature(body, sig, secret)).toBe(true);
    expect(verifyWhatsAppSignature(body, "sha256=deadbeef", secret)).toBe(false);
  });

  it("normalizes both direct JSON webhooks and Meta Cloud payloads", () => {
    const direct = normalizeInboundWebhookPayload({
      channel: "email",
      externalMessageId: "msg-001",
      from: "sales@supplier.in",
      subject: "Quote for boxes",
      text: "Rs 42 per box, 18% GST extra",
    });
    expect(direct.ok).toBe(true);
    if (direct.ok) {
      expect(direct.items).toHaveLength(1);
      expect(direct.items[0]?.channel).toBe("email");
    }

    const meta = normalizeInboundWebhookPayload({
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: "123456" },
                messages: [
                  {
                    id: "wamid.1",
                    from: "919876543210",
                    type: "text",
                    text: { body: "Quoted Rs 55 plus 18% GST" },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    expect(meta.ok).toBe(true);
    if (meta.ok) {
      expect(meta.items[0]?.externalMessageId).toBe("wamid.1");
      expect(meta.items[0]?.phoneNumberId).toBe("123456");
    }
  });
});

describe("supplier delivery notices", () => {
  it("matches one explicit order and skips ambiguous, tentative, and quoted text", () => {
    expect(readDeliveryNotice("PO-2026-0032", "Shipment will be delayed.")).toEqual({
      reportsDelay: true, orderNumber: "PO-2026-0032",
    });
    expect(readDeliveryNotice("PO-2026-0032 + PO-2026-0033", "Delivery is delayed.")).toEqual({
      reportsDelay: true, orderNumber: undefined,
    });
    expect(readDeliveryNotice("PO-2026-0032", "No delivery delay is expected.")).toEqual({
      reportsDelay: false, orderNumber: undefined,
    });
    expect(readDeliveryNotice("PO-2026-0032", "Thanks for checking.\n> Shipment is delayed.")).toEqual({
      reportsDelay: false, orderNumber: undefined,
    });
  });
});

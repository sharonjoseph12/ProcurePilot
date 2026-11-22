import { describe, expect, it } from "vitest";
import { generateOutreachMessage, parseQuote } from "@/lib/quote-parser";

const TODAY = "2026-11-22";

describe("parseQuote", () => {
  it("extracts price, freight, GST, delivery, credit, and MOQ", () => {
    const parsed = parseQuote(
      "₹4,900 + ₹300 transportation. GST 5% extra. Delivery within 10 days. 30 days credit. MOQ 500.",
      100,
      TODAY,
    );
    expect(parsed.unitPricePaise).toBe(490_000);
    expect(parsed.transportPaise).toBe(30_000);
    expect(parsed.gstRateBp).toBe(500);
    expect(parsed.gstIncluded).toBe(false);
    expect(parsed.deliveryDays).toBe(10);
    expect(parsed.paymentTerms).toBe("30 days credit");
    expect(parsed.moq).toBe(500);
    expect(parsed.warnings).toHaveLength(0);
  });

  it("handles inclusive GST and validity", () => {
    const parsed = parseQuote(
      "₹5,100 including transportation and GST. Valid for 7 days.",
      100,
      TODAY,
    );
    expect(parsed.unitPricePaise).toBe(510_000);
    expect(parsed.gstIncluded).toBe(true);
    expect(parsed.gstRateBp).toBe(1800);
    expect(parsed.validity).toBe("2026-11-29");
    expect(parsed.warnings.join(" ")).toContain("18%");
  });

  it("divides a stated total by the requirement quantity", () => {
    const parsed = parseQuote(
      "Total ₹5,000 for 100 pcs. GST 18% included.",
      100,
      TODAY,
    );
    expect(parsed.unitPricePaise).toBe(5_000);
    expect(parsed.gstRateBp).toBe(1800);
    expect(parsed.gstIncluded).toBe(true);
  });

  it("extracts a rate with freight and GST", () => {
    const parsed = parseQuote(
      "Rate: Rs 85/kg. Freight Rs 500. GST 12%.",
      100,
      TODAY,
    );
    expect(parsed.unitPricePaise).toBe(8_500);
    expect(parsed.transportPaise).toBe(50_000);
    expect(parsed.gstRateBp).toBe(1200);
  });

  it("warns when no price is present", () => {
    const parsed = parseQuote("We can supply this next week.", 100, TODAY);
    expect(parsed.unitPricePaise).toBeNull();
    expect(parsed.warnings.join(" ")).toContain("price");
  });
});

describe("generateOutreachMessage", () => {
  it("includes requirement facts and never reveals the target price", () => {
    const message = generateOutreachMessage({
      orgName: "Acme Textiles",
      buyerName: "Asha",
      supplierName: "Pune Fabrics",
      channel: "whatsapp",
      requirement: {
        productName: "cotton T-shirts",
        specs: "180 GSM, round neck",
        quantity: 2000,
        unit: "pcs",
        deliveryBy: "2026-12-07",
        deliveryLocation: "Pune",
        qualityNotes: "No loose threads",
      },
    });
    expect(message).toContain("Pune Fabrics");
    expect(message).toContain("2,000 pcs");
    expect(message).toContain("180 GSM");
    expect(message).toContain("2026-12-07");
    expect(message).toContain("Pune");
    expect(message).not.toContain("280");
    expect(message.toLowerCase()).not.toContain("target price");
  });
});

import { expect, it } from "vitest";
import { savingsReceipt, priceMemory } from "../src/lib/evidence";
import { translatedOffer } from "../src/lib/reply";
import { parseQuote } from "../src/lib/quote-parser";
import { transcribe } from "../src/lib/voice";
import type { ReconciliationSummary } from "../src/lib/purchase";

const summary: ReconciliationSummary = {
  orderedQuantity: 10, receivedQuantity: 10, inspectedQuantity: 10, acceptedQuantity: 10,
  invoicedQuantity: 10, defectiveQuantity: 0, outstandingQuantity: 0, poTotalPaise: 10000,
  acceptedValuePaise: 10000, invoicedTotalPaise: 10000, overbilledPaise: 0, flags: [], status: "matched",
};

it("separates verified invoice savings, extra costs and estimates", () => {
  expect(savingsReceipt(10500, "completed", summary)).toMatchObject({actual: 500, perAccepted: 1000});
  expect(savingsReceipt(10500, "sent", summary).actual).toBeNull();
  for (const change of [{ acceptedQuantity: 9 }, { inspectedQuantity: 9 }, { invoicedQuantity: 9 },
    { receivedQuantity: 9 }, { defectiveQuantity: 1 }, { invoicedTotalPaise: 9900 }]) {
    expect(savingsReceipt(10500, "completed", {...summary, ...change}).actual).toBeNull();
  }
  expect(savingsReceipt(10500, "completed", {...summary, status: "discrepancy_open"}).actual).toBeNull();
  expect(savingsReceipt(10500, "completed", {...summary, status: "resolved", invoicedTotalPaise: 11000}))
    .toMatchObject({actual: -500, projected: 500, variance: 1000});
});

it("separates lot size, unit and specifications in price history", () => {
  const row = { productKey: "cloth", productName: "Cloth", specs: "cotton", quantity: 50,
    unit: "m", createdAt: "2026-01-01", landedUnitPaise: 1000, requirementId: "r" };
  const memory = priceMemory([row, {...row, quantity: 25}, {...row, unit: "kg"}, {...row, specs: "linen"},
    {...row, createdAt: "2026-03-01", landedUnitPaise: 900}]);
  expect(memory).toHaveLength(4);
  expect(memory[0]).toMatchObject({ count: 2, change: -100 });
  expect(memory[1]?.change).toBeNull();
});

it.each(["ml","hi","ta"] as const)("keeps exact terms in %s", language => {
  const text = translatedOffer({ supplierName: "Supplier", productName: "Cotton", unit: "kg",
    unitPricePaise: 10925, quantity: 45, transportPaise: 12000, packagingPaise: 0, otherPaise: 0,
    deliveryDays: 7, paymentTerms: "Net 30", creditDays: 30, moq: 40 }, language, "credit");
  for (const term of ["₹109.25", "₹120", "Net 30", "45 kg", "40 kg"]) expect(text).toContain(term);
});

it("parses spoken currency, GST and freight", () => {
  expect(parseQuote("125 rupees per unit, 5 percent GST, freight 200 rupees", 50))
    .toMatchObject({ unitPricePaise: 12500, gstRateBp: 500, transportPaise: 20000 });
});

it("rejects unsupported speech options before spawning a process", async () => {
  await expect(transcribe(Buffer.from("x"), "-f", true)).rejects.toThrow("supported language");
  await expect(transcribe(Buffer.alloc(6000001), "ml", false)).rejects.toThrow("6 MB");
});

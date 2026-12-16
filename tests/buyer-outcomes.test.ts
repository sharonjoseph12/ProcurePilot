import { expect, it } from "vitest";
import { billingCheck, buyerOutcomes, clarification } from "@/lib/buyer-outcomes";

const row = {
  id: "a", poNumber: "PO-A", supplier: "Mill", product: "Cloth", poStatus: "completed", quote: 12000,
  status: "matched", orderedQuantity: 10, receivedQuantity: 10, inspectedQuantity: 10,
  acceptedQuantity: 10, defectiveQuantity: 0, invoicedQuantity: 10, invoicedTotalPaise: 10000, poTotalPaise: 10000,
} as const;

it("nets increases against reductions only for invoice-verified completed orders", () => {
  const result = buyerOutcomes([
    row, { ...row, id: "b", status: "resolved", invoicedTotalPaise: 13000 },
    { ...row, quote: null }, { ...row, receivedQuantity: 8 }, { ...row, poStatus: "cancelled" },
    { ...row, poStatus: "draft" }, { ...row, poStatus: "sent" },
  ]);
  expect(result).toMatchObject({ completed: 4, reductions: 2000, increases: 1000, net: 1000 });
  expect(result.verified.map(item => item.id)).toEqual(["a", "b"]);
  expect(result.checks).toEqual([]);
});

it("prioritizes order overages without double-counting accepted value differences", () => {
  const shortage = { ...row, status: "discrepancy_open", acceptedQuantity: 8, defectiveQuantity: 2 } as const;
  const result = buyerOutcomes([shortage, { ...shortage, id: "b", invoicedTotalPaise: 10500 }]);
  expect(result.checks.map(item => [item.id, item.amount])).toEqual([["a", 2000], ["b", 500]]);
  expect(result.verified).toHaveLength(0);
  expect(clarification("PO-A", "m", ["AB-42"], shortage)).toContain("AB-42");
  expect(clarification("PO-A", "m", [], shortage)).toContain("₹20 difference");
  expect(clarification("PO-A", "m", [], { ...shortage, status: "resolved" })).toBeNull();
});

it("withholds estimates until all received units have an inspection outcome", () => {
  const partial = { ...row, status: "discrepancy_open", acceptedQuantity: 5, inspectedQuantity: 5 } as const;
  expect(billingCheck(partial)).toBeNull();
  expect(billingCheck({ ...partial, inspectedQuantity: 10 })).toBeNull();
  expect(billingCheck({ ...partial, receivedQuantity: 5, poTotalPaise: 10001 })?.basis).toBe(5001);
  expect(billingCheck({ ...partial, invoicedTotalPaise: 10050 })?.amount).toBe(50);
});

import { expect, it } from "vitest";
import { revisionDraft } from "@/lib/reply-revision";

it("suggests explicit unit prices and distinguishes waived freight from silence", () => {
  expect(revisionDraft("₹268 per piece, freight waived, delivery in 10 days, 30 days credit", 2000, "pcs"))
    .toMatchObject({ unitPricePaise: 26800, transportPaise: 0, deliveryDays: 10, creditDays: 30 });
  expect(revisionDraft("Unit price ₹268 freight waived", 100, "pcs").transportPaise).toBe(0);
  expect(revisionDraft("Unit price: ₹12.35, MOQ 100", 800, "pcs"))
    .toMatchObject({ unitPricePaise: 1235, transportPaise: null, moq: 100 });
});

it("leaves the price blank for totals, charges and competing rates", () => {
  for (const body of ["Total ₹1,20,000", "Freight ₹350", "₹88/kg or ₹82/kg for bulk"]) {
    expect(revisionDraft(body, 500, "kg").unitPricePaise).toBeNull();
  }
});

it("checks billing units, including aliases and unknown units", () => {
  expect(revisionDraft("Unit price ₹268 per piece", 100, "m")).toMatchObject({
    unitPricePaise: null, conflictingUnit: "piece",
  });
  expect(revisionDraft("₹90/metre", 100, "m").unitPricePaise).toBe(9000);
  expect(revisionDraft("₹90/pallet", 100, "pcs").unitPricePaise).toBeNull();
});

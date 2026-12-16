import { expect, it } from "vitest";
import { offerBlocker } from "../src/lib/offer-review";

const today = "2026-12-14";
const quote = { validity: today, moq: 50 };
const active = { status: "active", currentActor: "supplier", currentMoq: null, roundCount: 1 };

it("accepts the last valid day and checks the original minimum if omitted", () => {
  expect(offerBlocker(quote, 50, today)).toBeNull();
  expect(offerBlocker(quote, 50, "2026-12-15", active, "supplier_offer")).toContain("Expired");
  expect(offerBlocker(quote, 49, today, active, "supplier_offer")).toContain("Minimum");
  expect(offerBlocker(quote, 49, today, { ...active, currentMoq: 49 }, "supplier_offer")).toBeNull();
});

it("requires evidence for every negotiated revision", () => {
  expect(offerBlocker(quote, 50, today, { ...active, roundCount: 0 })).toBeNull();
  for (const kind of ["note", "counteroffer", undefined]) {
    expect(offerBlocker(quote, 50, today, active, kind)).toContain("revised offer");
  }
  for (const status of ["walked_away", "rejected"]) {
    expect(offerBlocker(quote, 50, today, { ...active, status }, "supplier_offer")).toContain("closed");
  }
});

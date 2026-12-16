import { expect, it } from "vitest";
import { advanceEstimate, analyzeMail, likelySupplierMail, offerFollowUp } from "@/lib/mail-agent";

const order = `Prices exclude GST. Delivery by 24 Dec 2026:
- 500 corrugated boxes, 400 mm
- 100 packing tape rolls
- 20 stretch film rolls

Quote 1 | First | A
500 boxes @ ₹42; 100 tape rolls @ ₹38; 20 film rolls @ ₹510.
Freight ₹650; subtotal with freight ₹35,650 before GST. Delivery in 3 business days. Payment: 30% advance.

Quote 2 | Bulk | B
Boxes ₹39 each (minimum 600); 100 tape rolls @ ₹35; 20 film rolls @ ₹485.
Quoted on 600 boxes: ₹36,600 before GST and freight. Freight not quoted.

Quote 3 | Partial | C
500 boxes @ ₹45; 100 tape rolls @ ₹36.50; stretch film unavailable.
Freight included; subtotal ₹26,150 before GST. Transit time not specified.

Quote 4 | Complete | D
500 boxes @ ₹41.50; 100 tape rolls @ ₹39; 20 film rolls @ ₹495.
Freight ₹900; subtotal with freight ₹35,450 before GST. Delivery in 4 calendar days. Payment: 50% advance, balance before dispatch. Valid through 23 Dec. Alternative: film @ ₹455 per roll.`;

it("separates supplier blocks, excludes alternatives and reconciles exact order totals", () => {
  const result = analyzeMail(order.replaceAll("\n", "\r\n"));
  expect(result.due).toBe("24 Dec 2026");
  expect(result.offers.map(o => o.computed)).toEqual([3565000,3660000,2615000,3545000]);
  expect(result.ranked.map(o => o.name)).toEqual(["Complete","First"]);
  expect(result.gap).toBe(20000);
  expect(result.ranked[0]).toMatchObject({ priority: "credit", validity: "23 Dec" });
  expect(result.offers[1]?.risks.join(" ")).toMatch(/500.*freight/);
  expect(result.offers[2]?.risks.join(" ")).toMatch(/stretch film.*transit/);
});

it("withholds rankings when request, tax basis or arithmetic cannot be reconciled", () => {
  expect(analyzeMail(order.slice(order.indexOf("Quote 1"))).ranked).toHaveLength(0);
  expect(analyzeMail(order.replace("₹35,450 before GST","₹35,450 GST included")).ranked).toHaveLength(0);
  expect(analyzeMail(order.replace("₹35,450","₹35,451")).ranked.map(o=>o.name)).toEqual(["First"]);
  expect(analyzeMail(order.replace("Freight ₹900", "Freight TBD")).ranked).toHaveLength(1);
});

it("distinguishes subject hints from actual extraction", () => {
  expect(likelySupplierMail("RFQ · 4 supplier quotes")).toBe(true);
  expect(likelySupplierMail("Meeting tomorrow")).toBe(false);
  expect(analyzeMail("₹50 per unit, delivery in 3 days").single?.deliveryDays).toBe(3);
});

it("compares advances on the reconciled total with integer half-up rounding", () => {
  const result = analyzeMail(order);
  expect(result.ranked.map(offer => offer.advance)).toEqual([1772500,1069500]);
  expect(result.advanceGap).toBe(703000);
  expect(advanceEstimate("12.5% deposit", 100)).toBe(13);
  expect(advanceEstimate("0% advance", 100)).toBe(0);
  for (const terms of ["Net 15", "15% or 20% advance", "110% advance", "50% deposit on goods only", ""]) {
    expect(advanceEstimate(terms, 999)).toBeNull();
  }
  expect(analyzeMail(order.replace("30% advance", "Net 15")).advanceGap).toBeNull();
});

it("keeps draft requests specific to one supplier and excludes competing prices", () => {
  const { offers, due } = analyzeMail(order);
  const drafts = offers.map(offer => offerFollowUp(offer, due));
  expect(drafts[1]).toContain("500 corrugated boxes");
  expect(drafts[1]).toContain("freight separately");
  expect(drafts[2]).toContain("stretch film rolls");
  expect(drafts[3]).toContain("reduce the advance");
  expect(drafts[3]).toContain("original specification");
  expect(drafts[3]).toContain("24 Dec 2026");
  expect(drafts.join("")).not.toMatch(/₹|Complete|Bulk|First|Partial/);
});

import { describe, expect, it } from "vitest";
import { parseRequirement } from "@/lib/requirement-parser";

const TODAY = "2026-11-22";

describe("parseRequirement", () => {
  it("extracts the PRD example", () => {
    const parsed = parseRequirement(
      "I need 2,000 cotton T-shirts, 180 GSM, round neck, with delivery within 15 days. My target landed price is ₹280 per piece.",
      TODAY,
    );
    expect(parsed.quantity).toBe(2000);
    expect(parsed.unit).toBe("pcs");
    expect(parsed.targetUnitPaise).toBe(28_000);
    expect(parsed.deliveryBy).toBe("2026-12-07");
    expect(parsed.productName.toLowerCase()).toContain("cotton t-shirts");
    expect(parsed.specs).toContain("180 GSM");
    expect(parsed.specs).toContain("round neck");
    expect(parsed.productKey).toBe("cotton t shirt");
    expect(parsed.warnings).toHaveLength(0);
  });

  it("extracts kg, an Indian date, location, and quality notes", () => {
    const parsed = parseRequirement(
      "Need 500 kg food-grade HDPE granules, delivery by 15/12/2026, deliver to Pune. Quality: food grade, no black specks.",
      TODAY,
    );
    expect(parsed.quantity).toBe(500);
    expect(parsed.unit).toBe("kg");
    expect(parsed.deliveryBy).toBe("2026-12-15");
    expect(parsed.deliveryLocation).toBe("Pune");
    expect(parsed.qualityNotes.toLowerCase()).toContain("food grade");
    expect(parsed.productName.toLowerCase()).toContain("hdpe");
  });

  it("extracts a box quantity and ISO date", () => {
    const parsed = parseRequirement("Order 12 boxes of A4 paper by 2026-12-01", TODAY);
    expect(parsed.quantity).toBe(12);
    expect(parsed.unit).toBe("box");
    expect(parsed.deliveryBy).toBe("2026-12-01");
    expect(parsed.productName).toBe("A4 paper");
  });

  it("converts fractional tonnes to kilograms", () => {
    const parsed = parseRequirement("We need 1.5 tons of steel rods", TODAY);
    expect(parsed.quantity).toBe(1500);
    expect(parsed.unit).toBe("kg");
    expect(parsed.productName).toBe("steel rods");
  });

  it("warns when quantity, target, and delivery are missing", () => {
    const parsed = parseRequirement("Need some packaging material", TODAY);
    expect(parsed.quantity).toBeNull();
    expect(parsed.targetUnitPaise).toBeNull();
    expect(parsed.deliveryBy).toBeNull();
    expect(parsed.productName).toBe("packaging material");
    expect(parsed.warnings.length).toBeGreaterThanOrEqual(3);
  });

  it("does not treat GSM, days, or percentages as quantity", () => {
    const parsed = parseRequirement(
      "I need cotton fabric 180 GSM, 15 days delivery, 18% GST applicable",
      TODAY,
    );
    expect(parsed.quantity).toBeNull();
    expect(parsed.unit).toBe("pcs");
  });
});

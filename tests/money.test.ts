import { describe, expect, it } from "vitest";
import { formatDate, formatINR } from "@/lib/format";
import {
  computeLandedCost,
  normalizeProductKey,
  parsePercentToBp,
  parseQuantity,
  parseRupeesToPaise,
  roundHalfUp,
} from "@/lib/money";

describe("parseRupeesToPaise", () => {
  it("parses Indian grouping and currency prefixes", () => {
    expect(parseRupeesToPaise("₹1,23,456.78")).toBe(12_345_678);
    expect(parseRupeesToPaise("Rs. 280")).toBe(28_000);
    expect(parseRupeesToPaise("INR 5,100")).toBe(510_000);
    expect(parseRupeesToPaise("0.05")).toBe(5);
  });

  it("parses lakh and crore", () => {
    expect(parseRupeesToPaise("1.5 lakh")).toBe(15_000_000);
    expect(parseRupeesToPaise("2 crore")).toBe(2_000_000_000);
  });

  it("rejects invalid input", () => {
    expect(parseRupeesToPaise("")).toBeNull();
    expect(parseRupeesToPaise("abc")).toBeNull();
    expect(parseRupeesToPaise("-50")).toBeNull();
    expect(parseRupeesToPaise("₹")).toBeNull();
  });

  it("rejects amounts beyond safe integer paise", () => {
    expect(parseRupeesToPaise("99999999999999999999999999")).toBeNull();
  });
});

describe("parseQuantity", () => {
  it("accepts grouped integers and strips units", () => {
    expect(parseQuantity("2,000")).toBe(2000);
    expect(parseQuantity("2000 pcs")).toBe(2000);
    expect(parseQuantity("500 kg")).toBe(500);
  });

  it("rejects zero, fractions, and text", () => {
    expect(parseQuantity("0")).toBeNull();
    expect(parseQuantity("2.5")).toBeNull();
    expect(parseQuantity("15 days")).toBeNull();
  });
});

describe("parsePercentToBp", () => {
  it("converts percentages to basis points", () => {
    expect(parsePercentToBp("18")).toBe(1800);
    expect(parsePercentToBp("5.5%")).toBe(550);
    expect(parsePercentToBp("28")).toBe(2800);
    expect(parsePercentToBp("abc")).toBeNull();
  });
});

describe("normalizeProductKey", () => {
  it("normalizes case, punctuation, and plurals", () => {
    expect(normalizeProductKey("Cotton T-Shirts")).toBe("cotton t shirt");
    expect(normalizeProductKey("Boxes")).toBe("box");
    expect(normalizeProductKey("Batteries")).toBe("battery");
    expect(normalizeProductKey("Glass")).toBe("glass");
    expect(normalizeProductKey("  HDPE   Granules ")).toBe("hdpe granule");
  });
});

describe("roundHalfUp", () => {
  it("rounds halves up", () => {
    expect(roundHalfUp(1, 2)).toBe(1);
    expect(roundHalfUp(1, 3)).toBe(0);
    expect(roundHalfUp(2, 3)).toBe(1);
    expect(roundHalfUp(5, 2)).toBe(3);
  });
});

describe("computeLandedCost", () => {
  it("adds GST, freight, packaging, and other charges", () => {
    const landed = computeLandedCost({
      unitPricePaise: 28_000,
      quantity: 2_000,
      gstRateBp: 500,
      gstIncluded: false,
      transportPaise: 30_000,
      packagingPaise: 0,
      otherPaise: 0,
    });
    expect(landed.basePaise).toBe(56_000_000);
    expect(landed.gstPaise).toBe(2_800_000);
    expect(landed.landedTotalPaise).toBe(58_830_000);
    expect(landed.landedUnitPaise).toBe(29_415);
  });

  it("extracts GST from an inclusive unit price", () => {
    const landed = computeLandedCost({
      unitPricePaise: 10_500,
      quantity: 1,
      gstRateBp: 500,
      gstIncluded: true,
      transportPaise: 0,
      packagingPaise: 0,
      otherPaise: 0,
    });
    expect(landed.gstPaise).toBe(500);
    expect(landed.landedTotalPaise).toBe(10_500);
    expect(landed.landedUnitPaise).toBe(10_500);
  });

  it("keeps large amounts exact", () => {
    const landed = computeLandedCost({
      unitPricePaise: 1_000_000,
      quantity: 10_000,
      gstRateBp: 1800,
      gstIncluded: false,
      transportPaise: 5_000_000,
      packagingPaise: 1_000_000,
      otherPaise: 500_000,
    });
    expect(landed.basePaise).toBe(10_000_000_000);
    expect(landed.gstPaise).toBe(1_800_000_000);
    expect(landed.landedTotalPaise).toBe(11_806_500_000);
    expect(Number.isSafeInteger(landed.landedTotalPaise)).toBe(true);
  });

  it("rejects invalid quantities and GST rates", () => {
    const base = {
      unitPricePaise: 1000,
      quantity: 1,
      gstRateBp: 1800,
      gstIncluded: false,
      transportPaise: 0,
      packagingPaise: 0,
      otherPaise: 0,
    };
    expect(() => computeLandedCost({ ...base, quantity: 0 })).toThrow();
    expect(() => computeLandedCost({ ...base, gstRateBp: 2801 })).toThrow();
  });
});

describe("format helpers", () => {
  it("formats whole rupees without decimals and fractional paise with two decimals", () => {
    expect(formatINR(28_000)).toBe("₹280");
    expect(formatINR(29_430)).toBe("₹294.30");
  });

  it("formats date-only strings and UTC timestamps in Asia/Kolkata", () => {
    expect(formatDate("2026-12-20")).toBe("20 Dec 2026");
    expect(formatDate("2026-12-04T19:12:00.000Z")).toBe("5 Dec 2026");
  });
});

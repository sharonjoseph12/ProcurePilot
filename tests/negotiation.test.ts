import { describe, expect, it } from "vitest";
import { computeBenchmark } from "@/lib/benchmark";
import {
  baseUnitForLandedTarget,
  buildSimulatorScenarios,
  closestCounteroffer,
  lastSupplierOffer,
  buildSupplierNegotiationProfile,
  deriveStrategy,
  evaluatePolicy,
  evaluateSuppliersForRequirement,
  generateCounterofferMessage,
  parseCreditDays,
  type CommercialBaseline,
  type PastSupplierNegotiation,
} from "@/lib/negotiation";

const BASELINE: CommercialBaseline = {
  unitPricePaise: 29_000,
  gstRateBp: 500,
  gstIncluded: false,
  transportPaise: 400_000,
  packagingPaise: 0,
  otherPaise: 0,
  landedTotalPaise: 61_300_000,
  landedUnitPaise: 30_650,
  deliveryDays: 12,
  paymentTerms: "50% advance",
  creditDays: 0,
  moq: 500,
};

function makePast(overrides: Partial<PastSupplierNegotiation> = {}): PastSupplierNegotiation {
  return {
    id: "n-1",
    productKey: "cotton t shirt",
    status: "agreed",
    initialUnitPricePaise: 30_000,
    initialLandedUnitPaise: 30_000,
    finalLandedUnitPaise: 28_500,
    initialTransportPaise: 300_000,
    finalTransportPaise: 0,
    initialCreditDays: 0,
    finalCreditDays: 30,
    roundCount: 3,
    createdAt: "2026-11-01T10:00:00Z",
    ...overrides,
  };
}

describe("parseCreditDays", () => {
  it("extracts credit periods and advance terms", () => {
    expect(parseCreditDays("30 days credit")).toBe(30);
    expect(parseCreditDays("Net 45d")).toBe(45);
    expect(parseCreditDays("Net 30")).toBe(30);
    expect(parseCreditDays("50% advance")).toBe(0);
    expect(parseCreditDays("")).toBeNull();
  });
});

describe("buildSupplierNegotiationProfile", () => {
  it("marks fewer than 2 completed negotiations as insufficient history", () => {
    const empty = buildSupplierNegotiationProfile([], 2);
    expect(empty.evidenceConfidence).toBe("insufficient");
    expect(empty.averageConcessionBp).toBeNull();
    expect(empty.patterns[0]).toContain("Insufficient supplier negotiation history");

    const one = buildSupplierNegotiationProfile([makePast()], 3);
    expect(one.evidenceConfidence).toBe("insufficient");
    expect(one.averageConcessionBp).toBeNull();
  });

  it("computes concession average, freight waivers, and credit extensions when >= 2 completed", () => {
    const profile = buildSupplierNegotiationProfile(
      [
        makePast({ id: "1", initialLandedUnitPaise: 30_000, finalLandedUnitPaise: 28_500, roundCount: 2, createdAt: "2026-11-01T10:00:00Z" }),
        makePast({ id: "2", initialLandedUnitPaise: 20_000, finalLandedUnitPaise: 19_000, roundCount: 4, createdAt: "2026-11-20T10:00:00Z" }),
      ],
      4,
    );
    expect(profile.evidenceConfidence).toBe("medium");
    expect(profile.agreedCount).toBe(2);
    expect(profile.averageConcessionBp).toBe(500); // 5%
    expect(profile.averageRounds).toBe(3);
    expect(profile.freightWaivedCount).toBe(2);
    expect(profile.creditExtendedCount).toBe(2);
    expect(profile.firstCompletedAt).toBe("2026-11-01T10:00:00Z");
    expect(profile.lastCompletedAt).toBe("2026-11-20T10:00:00Z");
    expect(profile.patterns.some((p) => p.startsWith("Evidence window:"))).toBe(true);
  });
});

describe("deriveStrategy", () => {
  it("uses requirement target and sets opening below target without exceeding quote", () => {
    const profile = buildSupplierNegotiationProfile([], 1);
    const strategy = deriveStrategy({
      quote: BASELINE,
      quantity: 2_000,
      unit: "pcs",
      requirementTargetUnitPaise: 28_000,
      requirementMaxUnitPaise: 29_500,
      benchmark: null,
      profile,
    });
    expect(strategy.targetUnitPaise).toBe(28_000);
    expect(strategy.maxUnitPaise).toBe(29_500);
    expect(strategy.openingUnitPaise).toBeLessThan(BASELINE.unitPricePaise);
    expect(strategy.openingLandedUnitPaise).toBeLessThanOrEqual(28_000);
    expect(strategy.recommendedLevers.some((item) => item.includes("freight waiver"))).toBe(true);
  });

  it("falls back to sufficient benchmark P25 when requirement target is unset", () => {
    const benchmark = computeBenchmark([
      { unitPaise: 27_500 },
      { unitPaise: 28_000 },
      { unitPaise: 29_000 },
      { unitPaise: 30_500 },
    ]);
    const strategy = deriveStrategy({
      quote: BASELINE,
      quantity: 2_000,
      unit: "pcs",
      requirementTargetUnitPaise: null,
      requirementMaxUnitPaise: null,
      benchmark,
      profile: buildSupplierNegotiationProfile([], 0),
    });
    expect(strategy.targetUnitPaise).toBe(benchmark!.p25);
    expect(strategy.targetReason).toContain("4 workspace quotes");
  });
});

describe("buildSimulatorScenarios", () => {
  it("computes exact integer-paise scenarios with freight waiver and credit trade-off", () => {
    const profile = buildSupplierNegotiationProfile([], 0);
    const scenarios = buildSimulatorScenarios({
      baseline: BASELINE,
      initialLandedTotalPaise: BASELINE.landedTotalPaise,
      initialLandedUnitPaise: BASELINE.landedUnitPaise,
      quantity: 2_000,
      unit: "pcs",
      targetUnitPaise: 28_000,
      maxUnitPaise: 29_500,
      openingUnitPaise: 25_600,
      profile,
    });

    expect(scenarios.length).toBeGreaterThanOrEqual(3);
    const targetScenario = scenarios.find((s) => s.id === "target-price")!;
    expect(targetScenario.landed.landedUnitPaise).toBe(28_000);
    expect(targetScenario.withinWalkAway).toBe(true);
    expect(targetScenario.evidenceNote).toContain("No probability shown");

    const freightScenario = scenarios.find((s) => s.id === "freight-waiver")!;
    expect(freightScenario.transportPaise).toBe(0);
    expect(freightScenario.savingsTotalPaise).toBeGreaterThan(0);

    const creditScenario = scenarios.find((s) => s.id === "credit-terms")!;
    expect(creditScenario.creditDays).toBe(30);

    const landed = scenarios.map((s) => s.landed.landedUnitPaise);
    expect(landed).toEqual([...landed].sort((a, b) => a - b));
  });
});

describe("generateCounterofferMessage", () => {
  it("includes commercial terms and never leaks walk-away ceiling", () => {
    const msg = generateCounterofferMessage({
      supplierName: "Tirupur Mills",
      contactName: "Ramesh",
      productName: "cotton T-shirts",
      quantity: 2_000,
      unit: "pcs",
      unitPricePaise: 26_500,
      transportPaise: 0,
      packagingPaise: 0,
      otherPaise: 0,
      deliveryDays: 12,
      paymentTerms: "30 days credit",
      creditDays: 30,
      moq: 2_000,
    });
    expect(msg).toContain("Ramesh");
    expect(msg).toContain("Packaging: ₹0 total");
    expect(msg).toContain("Other charges: ₹0 total");
    expect(msg).toContain("₹265");
    expect(msg).toContain("30 days credit");
    expect(msg).not.toContain("295");
    expect(msg).not.toContain("walk-away");
  });
});

describe("evaluatePolicy", () => {
  it("routes buyer approvals at or above org threshold to pending_approval", () => {
    const decision = evaluatePolicy({
      landedTotalPaise: 50_000_000,
      landedUnitPaise: 25_000,
      maxUnitPaise: 29_500,
      approvalThresholdPaise: 50_000_000,
      role: "buyer",
    });
    expect(decision.allowed).toBe(true);
    expect(decision.decision).toBe("pending_approval");
    expect(decision.exceedsThreshold).toBe(true);
  });

  it("allows owner to approve above org threshold", () => {
    const decision = evaluatePolicy({
      landedTotalPaise: 55_000_000,
      landedUnitPaise: 27_500,
      maxUnitPaise: 29_500,
      approvalThresholdPaise: 50_000_000,
      role: "owner",
    });
    expect(decision.allowed).toBe(true);
    expect(decision.decision).toBe("approved");
  });

  it("blocks buyer above walk-away and requires owner override reason", () => {
    const buyer = evaluatePolicy({
      landedTotalPaise: 40_000_000,
      landedUnitPaise: 31_000,
      maxUnitPaise: 29_500,
      approvalThresholdPaise: 0,
      role: "buyer",
    });
    expect(buyer.allowed).toBe(false);
    expect(buyer.decision).toBe("blocked_walkaway");

    const ownerNoReason = evaluatePolicy({
      landedTotalPaise: 40_000_000,
      landedUnitPaise: 31_000,
      maxUnitPaise: 29_500,
      approvalThresholdPaise: 0,
      role: "owner",
    });
    expect(ownerNoReason.allowed).toBe(false);
    expect(ownerNoReason.decision).toBe("needs_override_reason");

    const ownerWithReason = evaluatePolicy({
      landedTotalPaise: 40_000_000,
      landedUnitPaise: 31_000,
      maxUnitPaise: 29_500,
      approvalThresholdPaise: 0,
      role: "owner",
      overrideReason: "Urgent seasonal stock; only vendor with 5-day dispatch",
    });
    expect(ownerWithReason.allowed).toBe(true);
    expect(ownerWithReason.decision).toBe("approved");
  });
});

describe("evaluateSuppliersForRequirement", () => {
  it("ranks according to priority and discloses unmeasured delivery/quality", () => {
    const rankedFastest = evaluateSuppliersForRequirement(
      [
        {
          blocker: null,
          quoteId: "q1",
          negotiationId: "n1",
          negotiationStatus: "active",
          supplierId: "s1",
          supplierName: "Budget Mill",
          supplierVerification: "unverified",
          initialLandedUnitPaise: 30_000,
          effectiveLandedUnitPaise: 27_500,
          effectiveLandedTotalPaise: 55_000_000,
          deliveryDays: 14,
          paymentTerms: "Advance",
          creditDays: 0,
          moq: 500,
          roundCount: 2,
          responseRate: null,
          agreedNegotiationCount: 0,
        },
        {
          blocker: null,
          quoteId: "q2",
          negotiationId: null,
          negotiationStatus: null,
          supplierId: "s2",
          supplierName: "Fast Verified Mill",
          supplierVerification: "verified",
          initialLandedUnitPaise: 28_500,
          effectiveLandedUnitPaise: 28_500,
          effectiveLandedTotalPaise: 57_000_000,
          deliveryDays: 6,
          paymentTerms: "30 days credit",
          creditDays: 30,
          moq: 500,
          roundCount: 0,
          responseRate: 100,
          agreedNegotiationCount: 2,
        },
      ],
      null,
      "fastest_delivery",
    );

    expect(rankedFastest[0]?.supplierName).toBe("Fast Verified Mill");
    expect(rankedFastest[0]?.tradeOffSummary).toContain("not yet measured");
    expect(rankedFastest[0]?.tradeOffSummary).toContain("8 days faster than Budget Mill");
    expect(rankedFastest[0]?.tradeOffSummary).toContain("₹20,000 above");
    expect(rankedFastest[1]?.savingsUnitPaise).toBe(2_500);

    const a = rankedFastest[0]!;
    const b = { ...a, quoteId: "cheaper", effectiveLandedTotalPaise: a.effectiveLandedTotalPaise - 1 };
    const blocked = { ...b, blocker: "Expired", effectiveLandedTotalPaise: 1 };
    for (const priority of ["balanced", "lowest_cost", "verified_terms", "fastest_delivery"] as const) {
      const result = evaluateSuppliersForRequirement([a, b, blocked], null, priority);
      expect(result.map(r => r.quoteId)).toEqual(["cheaper", a.quoteId]);
      expect(evaluateSuppliersForRequirement([blocked], null, priority)).toEqual([]);
    }
  });
});

it("replays a supplier concession only with repeated agreements", () => {
  const replay = (past: PastSupplierNegotiation[]) => buildSimulatorScenarios({
    baseline: BASELINE, initialLandedTotalPaise: BASELINE.landedTotalPaise,
    initialLandedUnitPaise: BASELINE.landedUnitPaise, quantity: 2000, unit: "pcs",
    targetUnitPaise: 28000, maxUnitPaise: 29500, openingUnitPaise: 25600,
    profile: buildSupplierNegotiationProfile(past, past.length),
  }).find(s => s.id === "history");
  expect(replay([makePast()])).toBeUndefined();
  const result = replay([makePast(), makePast({id:"second"})]);
  expect(result?.transportPaise).toBe(BASELINE.transportPaise);
  expect(result?.landed.landedUnitPaise).toBe(29118);
});

it("keeps the latest supplier offer through proposals and notes", () => {
  const proposal = { actor: "buyer", kind: "counteroffer" };
  const offer = { actor: "supplier", kind: "supplier_offer" };
  const note = { actor: "supplier", kind: "note" };
  expect(lastSupplierOffer([proposal, note])).toBeUndefined();
  expect(lastSupplierOffer([{ ...offer }, offer, proposal, note])).toBe(offer);
});

it("suggests the smallest eligible concession reaching the exact order target", () => {
  const option = (id: string, landedTotalPaise: number, withinWalkAway = true) =>
    ({ id, landed: { landedTotalPaise }, withinWalkAway });
  const options = [option("history", 999), option("target-price", 995), option("credit-terms", 1000),
    option("opening-bulk", 1000), option("charges-waiver", 1001), option("freight-waiver", 1000, false)];
  expect(closestCounteroffer(options, 1100, 1000)).toBe(options[0]);
  expect(closestCounteroffer(options, 1000, 1000)).toBeUndefined();
  expect(closestCounteroffer(options, 1100, 994)).toBeUndefined();
});

it("keeps per-unit rounding within the order budget after charges and GST", () => {
  expect(baseUnitForLandedTarget(100, 10, 0, true, 2)).toBe(99);
  // 85 paise x 10 plus 18% GST costs 1003 paise against a 1000 paise budget.
  expect(baseUnitForLandedTarget(100, 10, 1800, false, 0)).toBe(84);
  expect(baseUnitForLandedTarget(100, 1, 1800, false, 0)).toBe(85);
});

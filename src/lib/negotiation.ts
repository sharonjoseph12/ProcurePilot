import { classifyQuote, type Benchmark, type BenchmarkPosition } from "./benchmark";
import type { NegotiationStatus, Role, Verification } from "./db/schema";
import { formatDate, formatINR } from "./format";
import { computeLandedCost, roundHalfUp, type LandedCost, type Paise } from "./money";

export type PastSupplierNegotiation = {
  id: string;
  productKey: string;
  status: NegotiationStatus;
  initialUnitPricePaise: Paise;
  initialLandedUnitPaise: Paise;
  finalLandedUnitPaise: Paise;
  initialTransportPaise: Paise;
  finalTransportPaise: Paise;
  initialCreditDays: number | null;
  finalCreditDays: number | null;
  roundCount: number;
  createdAt: string;
};

export type SupplierNegotiationProfile = {
  totalCount: number;
  completedCount: number;
  agreedCount: number;
  walkedAwayCount: number;
  rejectedCount: number;
  pastQuotesCount: number;
  evidenceConfidence: "insufficient" | "medium" | "high";
  averageConcessionBp: number | null;
  averageConcessionPaise: Paise | null;
  averageRounds: number | null;
  freightWaivedCount: number;
  creditExtendedCount: number;
  firstCompletedAt: string | null;
  lastCompletedAt: string | null;
  patterns: string[];
};

export type CommercialBaseline = {
  unitPricePaise: Paise;
  gstRateBp: number;
  gstIncluded: boolean;
  transportPaise: Paise;
  packagingPaise: Paise;
  otherPaise: Paise;
  landedTotalPaise: Paise;
  landedUnitPaise: Paise;
  deliveryDays: number | null;
  paymentTerms: string;
  creditDays: number | null;
  moq: number | null;
};

export type StrategyRecommendation = {
  targetUnitPaise: Paise;
  targetReason: string;
  maxUnitPaise: Paise | null;
  openingUnitPaise: Paise;
  openingLandedUnitPaise: Paise;
  openingReason: string;
  recommendedLevers: string[];
};

export type SimulatorScenario = {
  id: string;
  title: string;
  description: string;
  unitPricePaise: Paise;
  transportPaise: Paise;
  packagingPaise: Paise;
  otherPaise: Paise;
  deliveryDays: number | null;
  paymentTerms: string;
  creditDays: number | null;
  moq: number | null;
  landed: LandedCost;
  savingsTotalPaise: Paise;
  savingsUnitPaise: Paise;
  savingsBp: number;
  withinWalkAway: boolean;
  evidenceNote: string;
};

export type PolicyDecision = {
  allowed: boolean;
  decision:
    | "approved"
    | "pending_approval"
    | "forbidden"
    | "blocked_walkaway"
    | "needs_override_reason";
  reason: string;
  exceedsThreshold: boolean;
  exceedsWalkAway: boolean;
};

export type EvaluationPriority =
  | "balanced"
  | "lowest_cost"
  | "fastest_delivery"
  | "verified_terms";

export type SupplierCandidate = {
  blocker: string | null;
  quoteId: string;
  negotiationId: string | null;
  negotiationStatus: NegotiationStatus | null;
  supplierId: string;
  supplierName: string;
  supplierVerification: Verification;
  initialLandedUnitPaise: Paise;
  effectiveLandedUnitPaise: Paise;
  effectiveLandedTotalPaise: Paise;
  deliveryDays: number | null;
  paymentTerms: string;
  creditDays: number | null;
  moq: number | null;
  roundCount: number;
  responseRate: number | null;
  agreedNegotiationCount: number;
  measuredDeliveries?: number;
  onTimeDeliveryRate?: number | null;
  inspectedUnits?: number;
  defectRateBp?: number | null;
};

export type EvaluatedCandidate = SupplierCandidate & {
  rank: number;
  savingsUnitPaise: Paise;
  benchmarkPosition: BenchmarkPosition | null;
  tradeOffSummary: string;
};

export function parseCreditDays(paymentTerms: string): number | null {
  const lower = paymentTerms.trim().toLowerCase();
  if (!lower) return null;
  if (/\b(?:advance|prepaid|cod|cash on delivery|against delivery)\b/.test(lower)) return 0;
  const match =
    lower.match(/\bnet\s*(\d{1,3})\b/) ??
    lower.match(/(\d{1,3})\s*(?:days?|d)\b/);
  if (match?.[1]) {
    const days = Number(match[1]);
    return Number.isSafeInteger(days) && days >= 0 ? days : null;
  }
  return null;
}

/**
 * Estimates the base ex-charge unit price that lands near `targetLandedUnitPaise`
 * given the quote's tax treatment and total extra charges.
 */
export function baseUnitForLandedTarget(
  targetLandedUnitPaise: Paise,
  quantity: number,
  gstRateBp: number,
  gstIncluded: boolean,
  extrasPaise: Paise,
  rounding: "budget" | "nearest" = "budget",
): Paise {
  const targetTotal = targetLandedUnitPaise * quantity;
  const netAfterExtras = Math.max(quantity, targetTotal - extrasPaise);
  const rate = gstIncluded ? 0 : gstRateBp;
  const candidate = roundHalfUp(netAfterExtras * 10_000, quantity * (10_000 + rate));
  if (rounding === "nearest") return Math.max(1, candidate);
  // Rounding to a whole paise per unit can overshoot the order budget.
  const base = candidate * quantity;
  const total = base + roundHalfUp(base * rate, 10_000) + extrasPaise;
  return Math.max(1, total > targetTotal ? candidate - 1 : candidate);
}

export function buildSupplierNegotiationProfile(
  pastNegotiations: PastSupplierNegotiation[],
  pastQuotesCount: number,
): SupplierNegotiationProfile {
  const completed = pastNegotiations.filter(
    (item) =>
      item.status === "agreed" ||
      item.status === "walked_away" ||
      item.status === "rejected",
  );
  const agreed = completed.filter((item) => item.status === "agreed");
  const walkedAway = completed.filter((item) => item.status === "walked_away");
  const rejected = completed.filter((item) => item.status === "rejected");

  const freightWaivedCount = completed.filter(
    (item) => item.initialTransportPaise > 0 && item.finalTransportPaise === 0,
  ).length;
  const creditExtendedCount = completed.filter(
    (item) =>
      item.finalCreditDays !== null &&
      item.finalCreditDays > (item.initialCreditDays ?? 0),
  ).length;

  const evidenceConfidence: SupplierNegotiationProfile["evidenceConfidence"] =
    completed.length < 2 ? "insufficient" : completed.length < 5 ? "medium" : "high";

  let averageConcessionBp: number | null = null;
  let averageConcessionPaise: Paise | null = null;
  let averageRounds: number | null = null;

  if (completed.length >= 2) {
    const totalRounds = completed.reduce((sum, item) => sum + item.roundCount, 0);
    averageRounds = Math.round((totalRounds / completed.length) * 10) / 10;
  }

  if (completed.length >= 2 && agreed.length >= 1) {
    const bps = agreed.map((item) =>
      item.initialLandedUnitPaise > 0
        ? roundHalfUp(
            Math.max(0, item.initialLandedUnitPaise - item.finalLandedUnitPaise) * 10_000,
            item.initialLandedUnitPaise,
          )
        : 0,
    );
    const paise = agreed.map((item) =>
      item.initialLandedUnitPaise - item.finalLandedUnitPaise,
    );
    averageConcessionBp = Math.round(
      bps.reduce((sum, value) => sum + value, 0) / agreed.length,
    );
    averageConcessionPaise = Math.round(
      paise.reduce((sum, value) => sum + value, 0) / agreed.length,
    );
  }

  const completedDates = completed.map((item) => item.createdAt).sort();
  const firstCompletedAt = completedDates[0] ?? null;
  const lastCompletedAt = completedDates[completedDates.length - 1] ?? null;

  const patterns: string[] = [];
  if (evidenceConfidence === "insufficient") {
    patterns.push(
      `Insufficient supplier negotiation history (${completed.length} completed negotiation${
        completed.length === 1 ? "" : "s"
      }; ${pastQuotesCount} quote${pastQuotesCount === 1 ? "" : "s"} on record). Bounds rely on your requirement and workspace benchmark.`,
    );
  } else {
    if (agreed.length > 0 && averageConcessionBp !== null) {
      patterns.push(
        `Agreed ${agreed.length} of ${completed.length} completed negotiations with an average ${(
          averageConcessionBp / 100
        ).toFixed(1)}% landed reduction (${formatINR(averageConcessionPaise ?? 0)}/unit).`,
      );
    } else {
      patterns.push(
        `${completed.length} completed negotiations ended without agreement (${walkedAway.length} walked away, ${rejected.length} rejected).`,
      );
    }
    if (averageRounds !== null) {
      patterns.push(`Typically settled or closed in ${averageRounds} round${averageRounds === 1 ? "" : "s"}.`);
    }
    if (freightWaivedCount > 0) {
      patterns.push(
        `Waived freight charges in ${freightWaivedCount} prior negotiation${
          freightWaivedCount === 1 ? "" : "s"
        }.`,
      );
    }
    if (creditExtendedCount > 0) {
      patterns.push(
        `Extended payment credit in ${creditExtendedCount} prior negotiation${
          creditExtendedCount === 1 ? "" : "s"
        }.`,
      );
    }
  }

  if (completed.length > 0) {
    patterns.push(
      `Evidence window: ${formatDate(firstCompletedAt)} – ${formatDate(lastCompletedAt)} (${completed.length} completed).`,
    );
  }

  return {
    totalCount: pastNegotiations.length,
    completedCount: completed.length,
    agreedCount: agreed.length,
    walkedAwayCount: walkedAway.length,
    rejectedCount: rejected.length,
    pastQuotesCount,
    evidenceConfidence,
    averageConcessionBp,
    averageConcessionPaise,
    averageRounds,
    freightWaivedCount,
    creditExtendedCount,
    firstCompletedAt,
    lastCompletedAt,
    patterns,
  };
}

export function deriveStrategy(input: {
  quote: CommercialBaseline;
  quantity: number;
  unit: string;
  requirementTargetUnitPaise: Paise | null;
  requirementMaxUnitPaise: Paise | null;
  benchmark: Benchmark | null;
  profile: SupplierNegotiationProfile;
}): StrategyRecommendation {
  const { quote, quantity, unit, requirementTargetUnitPaise, requirementMaxUnitPaise, benchmark, profile } =
    input;

  let targetUnitPaise: Paise;
  let targetReason: string;

  if (requirementTargetUnitPaise !== null && requirementTargetUnitPaise > 0) {
    targetUnitPaise = requirementTargetUnitPaise;
    targetReason = "Taken from requirement target unit price.";
  } else if (benchmark && benchmark.confidence !== "insufficient") {
    targetUnitPaise =
      benchmark.p25 < quote.landedUnitPaise
        ? benchmark.p25
        : Math.min(quote.landedUnitPaise, benchmark.median);
    targetReason = `Derived from ${benchmark.count} workspace quotes (P25/median benchmark).`;
  } else if (profile.averageConcessionBp !== null && profile.averageConcessionBp > 0) {
    const boundedBp = Math.min(1500, Math.max(200, profile.averageConcessionBp));
    targetUnitPaise = Math.max(1, roundHalfUp(quote.landedUnitPaise * (10_000 - boundedBp), 10_000));
    targetReason = `Suggested ${(boundedBp / 100).toFixed(1)}% below quote from ${profile.agreedCount} prior agreed negotiations.`;
  } else {
    targetUnitPaise = Math.max(1, roundHalfUp(quote.landedUnitPaise * 95, 100));
    targetReason =
      "Suggested 5% opening reduction (no requirement target or 3-quote benchmark yet).";
  }

  const extras = quote.transportPaise + quote.packagingPaise + quote.otherPaise;
  const targetBaseUnit = baseUnitForLandedTarget(
    targetUnitPaise,
    quantity,
    quote.gstRateBp,
    quote.gstIncluded,
    extras,
  );

  // Opening anchor leaves room to meet near target without going above quoted unit price.
  const anchorFactor =
    profile.averageConcessionBp !== null && profile.averageConcessionBp >= 500 ? 96 : 97;
  const candidateOpening = Math.max(1, roundHalfUp(targetBaseUnit * anchorFactor, 100));
  const openingUnitPaise = Math.min(quote.unitPricePaise, candidateOpening);

  const openingLanded = computeLandedCost({
    unitPricePaise: openingUnitPaise,
    quantity,
    gstRateBp: quote.gstRateBp,
    gstIncluded: quote.gstIncluded,
    transportPaise: quote.transportPaise,
    packagingPaise: quote.packagingPaise,
    otherPaise: quote.otherPaise,
  });

  const openingReason =
    profile.evidenceConfidence === "insufficient"
      ? "Anchored slightly below target so counteroffers converge toward your target landed cost."
      : `Anchored for a ${profile.averageRounds ?? 2}-round convergence based on supplier history.`;

  const recommendedLevers: string[] = [];
  if (quote.transportPaise > 0) {
    recommendedLevers.push(
      `Ask for freight waiver (${formatINR(quote.transportPaise)} total${
        profile.freightWaivedCount > 0
          ? `, waived in ${profile.freightWaivedCount} prior deal${profile.freightWaivedCount === 1 ? "" : "s"}`
          : ""
      }).`,
    );
  }
  if (quote.packagingPaise + quote.otherPaise > 0) {
    recommendedLevers.push(
      `Request inclusion of ${formatINR(quote.packagingPaise + quote.otherPaise)} packaging/other charges.`,
    );
  }
  if (quote.creditDays === null || quote.creditDays < 30) {
    recommendedLevers.push(
      `Propose 30–45 days credit terms if supplier holds unit price firm.`,
    );
  }
  if (quote.moq !== null && quote.moq < quantity) {
    recommendedLevers.push(
      `Use full ${quantity.toLocaleString("en-IN")} ${unit} order commitment (above ${quote.moq.toLocaleString("en-IN")} MOQ) for volume discount.`,
    );
  }
  if (recommendedLevers.length === 0) {
    recommendedLevers.push(
      "Negotiate unit price directly alongside firm delivery date confirmation.",
    );
  }

  return {
    targetUnitPaise,
    targetReason,
    maxUnitPaise: requirementMaxUnitPaise,
    openingUnitPaise,
    openingLandedUnitPaise: openingLanded.landedUnitPaise,
    openingReason,
    recommendedLevers,
  };
}

export function buildSimulatorScenarios(input: {
  baseline: CommercialBaseline;
  initialLandedTotalPaise: Paise;
  initialLandedUnitPaise: Paise;
  quantity: number;
  unit: string;
  targetUnitPaise: Paise;
  maxUnitPaise: Paise | null;
  openingUnitPaise: Paise;
  profile: SupplierNegotiationProfile;
}): SimulatorScenario[] {
  const {
    baseline,
    initialLandedTotalPaise,
    initialLandedUnitPaise,
    quantity,
    unit,
    targetUnitPaise,
    maxUnitPaise,
    openingUnitPaise,
    profile,
  } = input;

  const evidenceNote =
    profile.evidenceConfidence === "insufficient"
      ? "Arithmetic scenario from current terms. No probability shown (insufficient supplier history)."
      : `Arithmetic scenario backed by ${profile.completedCount} prior supplier negotiation${
          profile.completedCount === 1 ? "" : "s"
        } (${formatDate(profile.firstCompletedAt)} – ${formatDate(
          profile.lastCompletedAt,
        )}); no probability shown without a validated model.`;

  const extras = baseline.transportPaise + baseline.packagingPaise + baseline.otherPaise;
  const targetBaseUnit = baseUnitForLandedTarget(
    targetUnitPaise,
    quantity,
    baseline.gstRateBp,
    baseline.gstIncluded,
    extras,
  );
  const clampedTargetBase = Math.min(baseline.unitPricePaise, targetBaseUnit);

  const makeScenario = (
    id: string,
    title: string,
    description: string,
    overrides: Partial<{
      unitPricePaise: Paise;
      transportPaise: Paise;
      packagingPaise: Paise;
      otherPaise: Paise;
      deliveryDays: number | null;
      paymentTerms: string;
      creditDays: number | null;
      moq: number | null;
    }>,
  ): SimulatorScenario => {
    const unitPricePaise = Math.max(1, overrides.unitPricePaise ?? baseline.unitPricePaise);
    const transportPaise = overrides.transportPaise ?? baseline.transportPaise;
    const packagingPaise = overrides.packagingPaise ?? baseline.packagingPaise;
    const otherPaise = overrides.otherPaise ?? baseline.otherPaise;
    const landed = computeLandedCost({
      unitPricePaise,
      quantity,
      gstRateBp: baseline.gstRateBp,
      gstIncluded: baseline.gstIncluded,
      transportPaise,
      packagingPaise,
      otherPaise,
    });
    const savingsTotalPaise = initialLandedTotalPaise - landed.landedTotalPaise;
    const savingsUnitPaise = initialLandedUnitPaise - landed.landedUnitPaise;
    const savingsBp =
      initialLandedTotalPaise > 0
        ? Math.round((savingsTotalPaise * 10_000) / initialLandedTotalPaise)
        : 0;
    return {
      id,
      title,
      description,
      unitPricePaise,
      transportPaise,
      packagingPaise,
      otherPaise,
      deliveryDays:
        overrides.deliveryDays !== undefined ? overrides.deliveryDays : baseline.deliveryDays,
      paymentTerms: overrides.paymentTerms ?? baseline.paymentTerms,
      creditDays:
        overrides.creditDays !== undefined ? overrides.creditDays : baseline.creditDays,
      moq: overrides.moq !== undefined ? overrides.moq : baseline.moq,
      landed,
      savingsTotalPaise,
      savingsUnitPaise,
      savingsBp,
      withinWalkAway: maxUnitPaise === null || landed.landedUnitPaise <= maxUnitPaise,
      evidenceNote,
    };
  };

  const scenarios: SimulatorScenario[] = [
    makeScenario(
      "target-price",
      "Direct target unit price",
      `Move unit price to ${formatINR(clampedTargetBase)} while keeping existing freight and terms.`,
      { unitPricePaise: clampedTargetBase },
    ),
  ];

  if (baseline.transportPaise > 0) {
    const midUnit = Math.max(
      1,
      roundHalfUp(baseline.unitPricePaise + clampedTargetBase, 2),
    );
    scenarios.push(
      makeScenario(
        "freight-waiver",
        "Freight waiver + split price cut",
        `Waive ${formatINR(baseline.transportPaise)} freight and meet halfway on unit price (${formatINR(midUnit)}).`,
        { unitPricePaise: midUnit, transportPaise: 0 },
      ),
    );
  } else if (baseline.packagingPaise + baseline.otherPaise > 0) {
    const midUnit = Math.max(
      1,
      roundHalfUp(baseline.unitPricePaise + clampedTargetBase, 2),
    );
    scenarios.push(
      makeScenario(
        "charges-waiver",
        "Waive packaging & extra charges",
        "Eliminate packaging/other charges alongside a midpoint unit-price reduction.",
        { unitPricePaise: midUnit, packagingPaise: 0, otherPaise: 0 },
      ),
    );
  }

  scenarios.push(
    makeScenario(
      "opening-bulk",
      "Opening anchor with full-order commitment",
      `Open at ${formatINR(openingUnitPaise)}/${unit} committing to the full ${quantity.toLocaleString("en-IN")} ${unit} lot.`,
      {
        unitPricePaise: openingUnitPaise,
        transportPaise: 0,
        moq: quantity,
      },
    ),
  );

  if (profile.agreedCount >= 2 && profile.averageConcessionBp && profile.averageConcessionBp < 10000) {
    const replayTarget = roundHalfUp(initialLandedUnitPaise * (10000 - profile.averageConcessionBp), 10000);
    const replayPrice = baseUnitForLandedTarget(replayTarget, quantity, baseline.gstRateBp, baseline.gstIncluded, extras, "nearest");
    if (replayPrice < baseline.unitPricePaise) {
      scenarios.push(makeScenario("history", "Replay past concessions",
        `Apply the average landed reduction of ${(profile.averageConcessionBp / 100).toFixed(2)}% across ${profile.agreedCount} agreements with this supplier to the original quote. Current charges stay fixed.`,
        { unitPricePaise: replayPrice }));
    }
  }
  const nextCredit = Math.max(30, (baseline.creditDays ?? 0) + 15);
  const modestUnit = Math.max(1, roundHalfUp(baseline.unitPricePaise * 98, 100));
  scenarios.push(
    makeScenario(
      "credit-terms",
      "Modest cut + extended payment credit",
      `Accept a 2% unit-price cut (${formatINR(modestUnit)}) in exchange for ${nextCredit} days credit.`,
      {
        unitPricePaise: modestUnit,
        creditDays: nextCredit,
        paymentTerms: `${nextCredit} days credit`,
      },
    ),
  );

  return scenarios.sort(
    (a, b) =>
      a.landed.landedUnitPaise - b.landed.landedUnitPaise ||
      b.savingsTotalPaise - a.savingsTotalPaise,
  );
}

export function generateCounterofferMessage(input: {
  question?: string | null;
  supplierName: string;
  contactName?: string;
  productName: string;
  quantity: number;
  unit: string;
  unitPricePaise: Paise;
  transportPaise: Paise;
  packagingPaise: Paise;
  otherPaise: Paise;
  deliveryDays: number | null;
  paymentTerms: string;
  creditDays: number | null;
  moq: number | null;
  qualityTerms?: string;
}): string {
  const greeting = input.contactName ? `Hello ${input.contactName},` : `Hello ${input.supplierName} team,`;
  const lines = [
    greeting,
    `Thank you for your offer on ${input.quantity.toLocaleString("en-IN")} ${input.unit} of ${input.productName}.`,
    `To finalize this order, could we proceed on the following commercial terms:`,
    `- Unit price: ${formatINR(input.unitPricePaise)} per ${input.unit}`,
    `- Freight: ${input.transportPaise === 0 ? "Included / ₹0" : `${formatINR(input.transportPaise)} total`}`,
  ];

  lines.push(`- Packaging: ${formatINR(input.packagingPaise)} total`);
  lines.push(`- Other charges: ${formatINR(input.otherPaise)} total`);
  if (input.deliveryDays !== null) {
    lines.push(`- Delivery timeline: within ${input.deliveryDays} days`);
  }
  if (input.paymentTerms) {
    lines.push(`- Payment terms: ${input.paymentTerms}`);
  } else if (input.creditDays !== null) {
    lines.push(
      `- Payment terms: ${input.creditDays === 0 ? "Against delivery" : `${input.creditDays} days credit`}`,
    );
  }
  if (input.moq !== null) {
    lines.push(`- Minimum order: ${input.moq.toLocaleString("en-IN")} ${input.unit}`);
  }
  if (input.qualityTerms) {
    lines.push(`- Quality terms: ${input.qualityTerms}`);
  }
  lines.push(input.question ?? "Please confirm if these terms work for you so we can move ahead with approval.");
  return lines.join("\n");
}

export function evaluatePolicy(input: {
  landedTotalPaise: Paise;
  landedUnitPaise: Paise;
  maxUnitPaise: Paise | null;
  approvalThresholdPaise: Paise;
  role: Role;
  overrideReason?: string;
}): PolicyDecision {
  const {
    landedTotalPaise,
    landedUnitPaise,
    maxUnitPaise,
    approvalThresholdPaise,
    role,
    overrideReason = "",
  } = input;

  const exceedsThreshold =
    approvalThresholdPaise > 0 && landedTotalPaise >= approvalThresholdPaise;
  const exceedsWalkAway = maxUnitPaise !== null && landedUnitPaise > maxUnitPaise;

  if (role === "viewer") {
    return {
      allowed: false,
      decision: "forbidden",
      reason: "Viewers cannot approve commercial agreements.",
      exceedsThreshold,
      exceedsWalkAway,
    };
  }

  if (exceedsWalkAway) {
    if (role !== "owner") {
      return {
        allowed: false,
        decision: "blocked_walkaway",
        reason: `Effective landed unit cost (${formatINR(landedUnitPaise)}) exceeds the walk-away limit (${formatINR(maxUnitPaise ?? 0)}). Negotiate lower or escalate to an owner.`,
        exceedsThreshold,
        exceedsWalkAway,
      };
    }
    if (!overrideReason.trim()) {
      return {
        allowed: false,
        decision: "needs_override_reason",
        reason: `Effective landed unit cost (${formatINR(landedUnitPaise)}) exceeds the walk-away limit (${formatINR(maxUnitPaise ?? 0)}). Provide an override reason to approve.`,
        exceedsThreshold,
        exceedsWalkAway,
      };
    }
  }

  if (exceedsThreshold && role !== "owner") {
    return {
      allowed: true,
      decision: "pending_approval",
      reason: `Landed total (${formatINR(landedTotalPaise)}) is at or above the organization approval threshold (${formatINR(approvalThresholdPaise)}). Submitted for owner approval.`,
      exceedsThreshold,
      exceedsWalkAway,
    };
  }

  return {
    allowed: true,
    decision: "approved",
    reason: exceedsThreshold
      ? "Approved by owner above organization approval threshold."
      : exceedsWalkAway
        ? "Approved by owner with recorded walk-away override."
        : "Approved within organization threshold and walk-away bounds.",
    exceedsThreshold,
    exceedsWalkAway,
  };
}

export function evaluateSuppliersForRequirement(
  offers: SupplierCandidate[],
  benchmark: Benchmark | null,
  priority: EvaluationPriority,
): EvaluatedCandidate[] {
  const candidates = offers.filter((offer) => !offer.blocker);
  if (candidates.length === 0) return [];
  const showBenchmark = benchmark !== null && benchmark.confidence !== "insufficient";

  const minCost = Math.min(...candidates.map((c) => c.effectiveLandedTotalPaise));
  const maxCost = Math.max(...candidates.map((c) => c.effectiveLandedTotalPaise));
  const knownDeliveries = candidates
    .map((c) => c.deliveryDays)
    .filter((d): d is number => d !== null);
  const minDelivery = knownDeliveries.length > 0 ? Math.min(...knownDeliveries) : 0;
  const maxDelivery = knownDeliveries.length > 0 ? Math.max(...knownDeliveries) : 0;
  const medianDelivery =
    knownDeliveries.length > 0
      ? [...knownDeliveries].sort((a, b) => a - b)[Math.floor(knownDeliveries.length / 2)]!
      : 0;

  const balancedPenalty = (c: SupplierCandidate): number => {
    const costSpan = Math.max(1, maxCost - minCost);
    const costTerm = ((c.effectiveLandedTotalPaise - minCost) * 6000) / costSpan;
    const deliveryVal = c.deliveryDays ?? medianDelivery;
    const deliverySpan = Math.max(1, maxDelivery - minDelivery);
    const deliveryTerm =
      knownDeliveries.length > 0
        ? ((deliveryVal - minDelivery) * 2000) / deliverySpan
        : 0;
    const verificationPenalty = c.supplierVerification === "verified" ? 0 : 1000;
    const creditBonus = (c.creditDays ?? 0) >= 30 ? 0 : 600;
    const reliabilityPenalty =
      c.onTimeDeliveryRate !== null && c.onTimeDeliveryRate !== undefined
        ? Math.round((100 - c.onTimeDeliveryRate) * 20)
        : 0;
    const defectPenalty =
      c.defectRateBp !== null && c.defectRateBp !== undefined
        ? Math.min(1500, c.defectRateBp)
        : 0;
    return Math.round(
      costTerm +
        deliveryTerm +
        verificationPenalty +
        creditBonus +
        reliabilityPenalty +
        defectPenalty,
    );
  };

  const sorted = [...candidates].sort((a, b) => {
    if (priority === "lowest_cost") {
      return (
        a.effectiveLandedTotalPaise - b.effectiveLandedTotalPaise ||
        (a.deliveryDays ?? 9999) - (b.deliveryDays ?? 9999)
      );
    }
    if (priority === "fastest_delivery") {
      return (
        (a.deliveryDays ?? 9999) - (b.deliveryDays ?? 9999) ||
        a.effectiveLandedTotalPaise - b.effectiveLandedTotalPaise
      );
    }
    if (priority === "verified_terms") {
      const av = a.supplierVerification === "verified" ? 0 : 1;
      const bv = b.supplierVerification === "verified" ? 0 : 1;
      return (
        av - bv ||
        (b.creditDays ?? 0) - (a.creditDays ?? 0) ||
        a.effectiveLandedTotalPaise - b.effectiveLandedTotalPaise
      );
    }
    return (
      balancedPenalty(a) - balancedPenalty(b) ||
      a.effectiveLandedTotalPaise - b.effectiveLandedTotalPaise
    );
  });

  const cheapest = sorted.find(c => c.effectiveLandedTotalPaise === minCost)!;
  return sorted.map((candidate, index) => {
    const savingsUnitPaise =
      candidate.initialLandedUnitPaise - candidate.effectiveLandedUnitPaise;
    const benchmarkPosition =
      showBenchmark && benchmark
        ? classifyQuote(candidate.effectiveLandedUnitPaise, benchmark)
        : null;

    const parts: string[] = [];
    const premium = candidate.effectiveLandedTotalPaise - minCost;
    if (sorted.length > 1) {
      parts.push(premium === 0 ? "Lowest order total" : `${formatINR(premium)} above the lowest order total`);
      if (premium > 0 && candidate.deliveryDays !== null && cheapest.deliveryDays !== null) {
        const days = cheapest.deliveryDays - candidate.deliveryDays;
        if (days !== 0) {
          parts.push(`${Math.abs(days)} ${Math.abs(days) === 1 ? "day" : "days"} ${days > 0 ? "faster" : "slower"} than ${cheapest.supplierName}`);
        }
      }
    }
    if (savingsUnitPaise > 0) {
      parts.push(`reduced ${formatINR(savingsUnitPaise)}/unit in negotiation`);
    }
    if (candidate.deliveryDays !== null) {
      parts.push(`${candidate.deliveryDays}-day delivery`);
    } else {
      parts.push("delivery timeline unstated");
    }
    parts.push(
      candidate.supplierVerification === "verified"
        ? "verified vendor"
        : "unverified vendor",
    );
    if (candidate.creditDays !== null && candidate.creditDays > 0) {
      parts.push(`${candidate.creditDays}-day credit`);
    }

    const hasOnTime =
      candidate.onTimeDeliveryRate !== null &&
      candidate.onTimeDeliveryRate !== undefined;
    const hasDefect =
      candidate.defectRateBp !== null && candidate.defectRateBp !== undefined;
    let outcomeSuffix = "Delivery & defect history: not yet measured.";
    if (hasOnTime || hasDefect) {
      const outcomeParts: string[] = [];
      if (hasOnTime) {
        outcomeParts.push(
          `${candidate.onTimeDeliveryRate}% on-time (${candidate.measuredDeliveries ?? 0} measured)`,
        );
      } else {
        outcomeParts.push("on-time delivery not yet measured");
      }
      if (hasDefect) {
        outcomeParts.push(
          `${((candidate.defectRateBp ?? 0) / 100).toFixed(2)}% defect rate (${candidate.inspectedUnits ?? 0} inspected)`,
        );
      } else {
        outcomeParts.push("defect rate not yet measured");
      }
      outcomeSuffix = `Verified outcomes: ${outcomeParts.join(" · ")}.`;
    }

    return {
      ...candidate,
      rank: index + 1,
      savingsUnitPaise,
      benchmarkPosition,
      tradeOffSummary: `${parts.join(" · ")}. ${outcomeSuffix}`,
    };
  });
}

export function discountWarning(
  initialUnit: Paise,
  proposedUnit: Paise,
  initialTotal: Paise,
  proposedTotal: Paise,
): string | null {
  if (proposedUnit >= initialUnit || proposedTotal < initialTotal) return null;
  const difference = proposedTotal - initialTotal;
  const reduction = formatINR(initialUnit - proposedUnit);
  return difference === 0
    ? `The unit price fell by ${reduction}, but the landed total is unchanged. Check freight and other charges.`
    : `The unit price fell by ${reduction}, but the order costs ${formatINR(difference)} more. Reduce total charges by ${formatINR(difference)} to break even with the original quote.`;
}

export function lastSupplierOffer<T extends { actor: string; kind: string }>(rounds: T[]) {
  return rounds.findLast(round => round.actor === "supplier" && round.kind === "supplier_offer");
}

export function closestCounteroffer<T extends Pick<SimulatorScenario, "id" | "withinWalkAway"> & {
  landed: { landedTotalPaise: number };
}>(scenarios: T[], supplierTotal: Paise, targetTotal: Paise) {
  if (supplierTotal <= targetTotal) return;
  return scenarios.filter(s => s.withinWalkAway &&
    ["target-price", "freight-waiver", "charges-waiver", "history"].includes(s.id) &&
    s.landed.landedTotalPaise <= targetTotal)
    .sort((a, b) => b.landed.landedTotalPaise - a.landed.landedTotalPaise)[0];
}

import { computeLandedCost } from "./money";
import { createHash } from "node:crypto";
import type { Negotiation, Quote, Requirement, Role } from "./db/schema";

// Project both query shapes onto the same terms. Joined display fields and
// database property ordering must not change a review version.
export function agreementReview(
  requirement: Requirement,
  quote: Quote,
  negotiation: Negotiation | null,
  threshold: number,
  role: Role,
  supplierName: string,
) {
  const terms = {
    orgId: requirement.orgId, requirementId: requirement.id, quoteId: quote.id,
    supplierId: quote.supplierId, supplierName, role, threshold,
    product: requirement.productName, specs: requirement.specs, quality: requirement.qualityNotes,
    quantity: requirement.quantity, unit: requirement.unit, destination: requirement.deliveryLocation,
    deliveryBy: requirement.deliveryBy, status: requirement.status, updatedAt: requirement.updatedAt,
    negotiationId: negotiation?.id ?? null, round: negotiation?.roundCount ?? 0,
    negotiationStatus: negotiation?.status ?? null, revisedAt: negotiation?.updatedAt ?? null,
    limit: negotiation ? negotiation.maxUnitPaise : requirement.maxUnitPaise,
    price: negotiation?.currentUnitPricePaise ?? quote.unitPricePaise,
    gst: negotiation?.currentGstPaise ?? quote.gstPaise,
    gstRate: negotiation?.currentGstRateBp ?? quote.gstRateBp,
    included: negotiation?.currentGstIncluded ?? quote.gstIncluded,
    freight: negotiation?.currentTransportPaise ?? quote.transportPaise,
    packaging: negotiation?.currentPackagingPaise ?? quote.packagingPaise,
    other: negotiation?.currentOtherPaise ?? quote.otherPaise,
    total: negotiation?.currentLandedTotalPaise ?? quote.landedTotalPaise,
    landedUnit: negotiation?.currentLandedUnitPaise ?? quote.landedUnitPaise,
    deliveryDays: negotiation ? negotiation.currentDeliveryDays : quote.deliveryDays,
    payment: negotiation?.currentPaymentTerms ?? quote.paymentTerms,
    creditDays: negotiation?.currentCreditDays ?? null,
    minimum: negotiation?.currentMoq ?? quote.moq, validity: quote.validity,
    notes: quote.specsNote, outcome: negotiation?.outcomeNote ?? "",
  };
  const version = createHash("sha256").update(JSON.stringify(terms)).digest("hex");
  const computed = computeLandedCost({
    unitPricePaise: terms.price, quantity: terms.quantity, gstRateBp: terms.gstRate,
    gstIncluded: terms.included, transportPaise: terms.freight,
    packagingPaise: terms.packaging, otherPaise: terms.other,
  });
  const error = computed.landedTotalPaise !== terms.total || computed.gstPaise !== terms.gst ||
    computed.landedUnitPaise !== terms.landedUnit
    ? "These costs do not match the requested quantity. Record a corrected quote before approval."
    : null;
  return { ...terms, version, error };
}

import { formatDate } from "./format";

type Offer = {
  status: string;
  currentActor: string;
  currentMoq: number | null;
  roundCount: number;
};

// A negotiation has no separate validity field. Renew the quote explicitly.
export function offerBlocker(
  quote: { validity: string | null; moq: number | null },
  quantity: number,
  today: string,
  negotiation?: Offer | null,
  latestKind?: string | null,
): string | null {
  if (negotiation?.status === "agreed") return null;
  if (negotiation && !["active", "pending_approval"].includes(negotiation.status)) {
    return "Negotiation closed. Reopen it to review these terms.";
  }
  if (quote.validity && quote.validity < today) {
    return `Expired ${formatDate(quote.validity)}. Add a renewed quote for this requirement.`;
  }
  if (negotiation && (negotiation.currentActor !== "supplier" ||
      (negotiation.roundCount > 0 && latestKind !== "supplier_offer"))) {
    return "Record the supplier’s revised offer before approval. A proposal or note cannot confirm a price.";
  }
  const minimum = negotiation?.currentMoq ?? quote.moq;
  if (minimum !== null && minimum > quantity) {
    return `Minimum order of ${minimum.toLocaleString("en-IN")} exceeds ${quantity.toLocaleString("en-IN")} requested. Ask for a lower minimum.`;
  }
  return null;
}

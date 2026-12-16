import { addDays, formatDate, formatINR } from "./format";
import type { getNegotiations } from "./queries";

type Row = ReturnType<typeof getNegotiations>[number];

export function deliveryRisk(today: string, due: string | null, days: number | null) {
  if (!due) return null;
  if (due < today) return `Delivery deadline passed on ${formatDate(due)}. Confirm a new date.`;
  if (days === null || !Number.isSafeInteger(days) || days > 36500)
    return `Delivery due ${formatDate(due)}. Confirm the lead time.`;
  const arrival = addDays(today, days);
  return arrival > due
    ? `Ordering today puts delivery on ${formatDate(arrival)}, after the ${formatDate(due)} deadline.`
    : null;
}

export function buyingDecision(item: Row, today: string) {
  const total = item.revisedTotal ?? item.initialLandedTotalPaise;
  const unit = item.revisedUnit ?? item.initialLandedUnitPaise;
  const gap = total - item.quantity * item.targetUnitPaise;
  const minimum = item.revisedMoq ?? item.quoteMoq;
  const days = item.supplierRound === null ? item.quoteDeliveryDays : item.revisedDeliveryDays;
  const risk = deliveryRisk(today, item.deliveryBy, days);
  const orderBy = item.deliveryBy && !risk && days !== null ? addDays(item.deliveryBy, -days) : null;
  const closed = !["active", "pending_approval"].includes(item.status) ||
    ["approved", "closed", "cancelled"].includes(item.requirementStatus);
  const expiry = item.validity;
  const expired = expiry && expiry < today;
  const deadline = expiry && (!orderBy || expiry < orderBy) ? expiry : orderBy;
  const urgent = !closed && !!deadline && !expired && deadline <= addDays(today, 2);
  const detail = `/app/negotiations/${item.id}`;
  const decide = (rank: number, action: string, reason: string, href = detail) =>
    ({ item, total, unit, gap, closed, urgent, orderBy, deadline, rank, action, reason, href });

  if (closed) return decide(10, "View history", `Requirement ${item.requirementStatus}`);
  if (item.pendingReply) return decide(0, "Read reply", "Unreviewed message for this supplier and requirement.",
    `/app/inbox?view=messages&reply=${encodeURIComponent(item.pendingReply)}`);
  if (expired) return decide(1, "Renew quote", "Request updated terms before approval.",
    `/app/requirements/${item.requirementId}`);
  if (item.roundCount > 0 && item.supplierRound !== item.roundCount)
    return decide(3, "Check response", "Latest round is a proposal or note. Confirm supplier terms.");
  if (minimum !== null && minimum > item.quantity)
    return decide(2, "Negotiate minimum", `Minimum order is ${minimum.toLocaleString("en-IN")} ${item.unit}.`);
  if (risk) return decide(2, "Check delivery", risk, item.status === "pending_approval" ? detail + "#agreement" : detail);
  if (item.status === "pending_approval")
    return decide(4, "View approval", "Awaiting owner review.", detail + "#agreement");
  if (item.maxUnitPaise !== null && unit > item.maxUnitPaise)
    return decide(5, "Renegotiate", `Above the ${formatINR(item.maxUnitPaise)}/${item.unit} limit.`);
  if (gap > 0) return decide(6, "Negotiate price", `${formatINR(gap)} above the order target.`);
  return decide(7, "Review terms", gap === 0 ? "At target." : `${formatINR(-gap)} below the order target.`, detail + "#agreement");
}

export function buyingQueue(items: Row[], today: string) {
  return items.map(item => buyingDecision(item, today)).sort((a, b) =>
    Number(a.closed) - Number(b.closed) ||
    Number(b.urgent) - Number(a.urgent) ||
    (a.urgent ? a.deadline!.localeCompare(b.deadline!) : 0) ||
    a.rank - b.rank ||
    (a.rank === 6 ? b.gap - a.gap : 0) ||
    b.item.updatedAt.localeCompare(a.item.updatedAt));
}

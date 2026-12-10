import type {
  NegotiationStatus,
  PoStatus,
  ReconciliationStatus,
  RequirementStatus,
} from "./db/schema";

export const REQUIREMENT_STATUS_LABELS: Record<RequirementStatus, string> = {
  draft: "Draft",
  sourcing: "Sourcing",
  quoted: "Quoted",
  negotiating: "Negotiating",
  approved: "Approved",
  closed: "Closed",
  cancelled: "Cancelled",
};

export const REQUIREMENT_TRANSITIONS: Record<RequirementStatus, RequirementStatus[]> = {
  draft: ["sourcing", "cancelled"],
  sourcing: ["quoted", "negotiating", "closed", "cancelled"],
  quoted: ["negotiating", "closed", "cancelled"],
  negotiating: ["closed", "cancelled"],
  approved: ["closed"],
  closed: [],
  cancelled: [],
};

export const NEGOTIATION_STATUS_LABELS: Record<NegotiationStatus, string> = {
  active: "Active",
  pending_approval: "Pending approval",
  agreed: "Agreed",
  walked_away: "Walked away",
  rejected: "Rejected",
};

export const PO_STATUS_LABELS: Record<PoStatus, string> = {
  draft: "Draft",
  awaiting_approval: "Awaiting approval",
  sent: "Sent",
  acknowledged: "Acknowledged",
  partially_delivered: "Partially delivered",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const RECONCILIATION_STATUS_LABELS: Record<ReconciliationStatus, string> = {
  matched: "Matched",
  discrepancy_open: "Discrepancy open",
  resolved: "Resolved",
};

export function nextStatuses(status: RequirementStatus): RequirementStatus[] {
  return REQUIREMENT_TRANSITIONS[status];
}

export function canTransition(from: RequirementStatus, to: RequirementStatus): boolean {
  return REQUIREMENT_TRANSITIONS[from].includes(to);
}

import type { RequirementStatus } from "./db/schema";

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
  quoted: ["negotiating", "approved", "closed", "cancelled"],
  negotiating: ["approved", "closed", "cancelled"],
  approved: ["closed"],
  closed: [],
  cancelled: [],
};

export function nextStatuses(status: RequirementStatus): RequirementStatus[] {
  return REQUIREMENT_TRANSITIONS[status];
}

export function canTransition(from: RequirementStatus, to: RequirementStatus): boolean {
  return REQUIREMENT_TRANSITIONS[from].includes(to);
}

import type { OutreachChannel, OutreachStatus, RequirementStatus } from "./db/schema";

export const OUTREACH_STATUS_LABELS: Record<OutreachStatus, string> = {
  drafted: "Drafted",
  sent: "Sent",
  responded: "Responded",
  no_response: "No response",
};

export const OUTREACH_CHANNEL_LABELS: Record<OutreachChannel, string> = {
  whatsapp: "WhatsApp",
  email: "Email",
  phone: "Phone",
};

export const OUTREACH_TRANSITIONS: Record<OutreachStatus, OutreachStatus[]> = {
  drafted: ["drafted", "sent"],
  sent: ["sent", "responded", "no_response"],
  no_response: ["no_response", "responded"],
  responded: ["responded"],
};

export function nextOutreachStatuses(status: OutreachStatus): OutreachStatus[] {
  return OUTREACH_TRANSITIONS[status];
}


export function canRecordOutreachFollowUp(
  status: OutreachStatus,
  requirementStatus: RequirementStatus,
): boolean {
  return (status === "sent" || status === "no_response") &&
    requirementStatus !== "closed" && requirementStatus !== "cancelled";
}

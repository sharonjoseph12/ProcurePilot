import { and, desc, eq, inArray, or } from "drizzle-orm";
import { getDb } from "./db";
import { inboundMessages, negotiationRounds, negotiations, outboundMessages, requirements, suppliers } from "./db/schema";
import { getNegotiationsForRequirement, getOutreachForRequirement, getQuotesForRequirement } from "./queries";
import { formatINR } from "./format";
import { OUTREACH_CHANNEL_LABELS, OUTREACH_STATUS_LABELS } from "./outreach";

type Entry = { series?: string; paise?: number; date: string; label: string; text: string; href?: string; action?: string };
type Thread = { id: string; name: string; entries: Entry[] };

export function conversationRequirements(orgId: string) {
  return getDb().select({
    id: requirements.id, title: requirements.title, createdAt: requirements.createdAt,
    quantity: requirements.quantity, unit: requirements.unit,
  }).from(requirements).where(eq(requirements.orgId, orgId)).orderBy(desc(requirements.updatedAt)).all();
}

export function supplierThreads(orgId: string, requirementId: string) {
  const db = getDb();
  const threads = new Map<string, Thread>();
  function add(id: string, name: string, entry: Entry) {
    const thread = threads.get(id) ?? { id, name, entries: [] as Entry[] };
    thread.entries.push(entry);
    threads.set(id, thread);
  }

  const url = "/app/requirements/" + requirementId;
  const requests = getOutreachForRequirement(orgId, requirementId);
  for (const row of requests) {
    add(row.supplierId, row.supplierName, {
      date: row.sentAt ?? row.createdAt,
      label: OUTREACH_CHANNEL_LABELS[row.channel] + " · " + OUTREACH_STATUS_LABELS[row.status],
      text: row.message, href: url + "?outreach=" + row.id + "#thread-" + row.id,
      action: row.status === "drafted" ? "Review draft" : "Open request",
    });
  }

  const replies = db.select({ message: inboundMessages, name: suppliers.name })
    .from(inboundMessages)
    .innerJoin(suppliers, and(eq(suppliers.orgId, orgId), eq(suppliers.id, inboundMessages.supplierId)))
    .where(and(eq(inboundMessages.orgId, orgId), eq(inboundMessages.requirementId, requirementId))).all();
  for (const { message, name } of replies) {
    if (!message.supplierId || message.status === "dismissed") continue;
    const pending = message.status === "pending_review";
    add(message.supplierId, name, {
      date: message.receivedAt, label: OUTREACH_CHANNEL_LABELS[message.channel] +
        (pending ? " · Suggested match" : " · Reviewed reply"),
      text: message.body, href: "/app/inbox?view=messages&reply=" + message.id,
      action: pending ? "Review reply" : "View source",
    });
  }

  const offers = getNegotiationsForRequirement(orgId, requirementId);
  for (const quote of getQuotesForRequirement(orgId, requirementId)) {
    const negotiation = offers.find(row => row.quoteId === quote.id);
    add(quote.supplierId, quote.supplierName, {
      series: negotiation?.id, paise: quote.landedTotalPaise,
      date: quote.createdAt, label: "Recorded quote",
      text: formatINR(quote.landedTotalPaise) + " landed",
      href: negotiation ? "/app/negotiations/" + negotiation.id : url + "#quotes",
      action: negotiation ? "Open negotiation" : "Compare quotes",
    });
  }

  const rounds = db.select({ round: negotiationRounds, supplierId: negotiations.supplierId, name: suppliers.name })
    .from(negotiationRounds)
    .innerJoin(negotiations, and(eq(negotiations.orgId, orgId), eq(negotiations.id, negotiationRounds.negotiationId)))
    .innerJoin(suppliers, and(eq(suppliers.orgId, orgId), eq(suppliers.id, negotiations.supplierId)))
    .where(and(eq(negotiationRounds.orgId, orgId), eq(negotiations.requirementId, requirementId))).all();
  for (const { round, supplierId, name } of rounds) {
    const label = round.kind === "note" ? "Note" : round.actor === "buyer" ? "Buyer proposal" : "Supplier offer";
    add(supplierId, name, {
      series: round.negotiationId, paise: round.kind === "note" ? undefined : round.landedTotalPaise,
      date: round.createdAt, label: "Round " + round.roundNumber + " · " + label,
      text: (round.kind === "note" ? "" : formatINR(round.landedTotalPaise) + " landed\n") + round.message,
      href: "/app/negotiations/" + round.negotiationId, action: "Review rounds",
    });
  }

  const delivery = db.select().from(outboundMessages).where(and(eq(outboundMessages.orgId, orgId), or(
    and(eq(outboundMessages.entityType, "outreach"), inArray(outboundMessages.entityId, requests.map(r => r.id))),
    and(eq(outboundMessages.entityType, "negotiation_round"), inArray(outboundMessages.entityId, rounds.map(r => r.round.id))),
  ))).all();
  for (const row of delivery) {
    const thread = threads.get(row.supplierId);
    if (thread) thread.entries.push({
      date: row.createdAt, label: OUTREACH_CHANNEL_LABELS[row.channel] + " · " +
        (row.status === "sent" ? "Provider accepted" : "Send failed"),
      text: row.recipient, href: "/app/inbox?view=sent", action: "Outgoing messages",
    });
  }
  for (const thread of threads.values()) thread.entries.sort((a, b) => a.date.localeCompare(b.date));
  return [...threads.values()].sort((a, b) => b.entries.at(-1)!.date.localeCompare(a.entries.at(-1)!.date));
}

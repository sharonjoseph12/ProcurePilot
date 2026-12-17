import { and, asc, eq, like } from "drizzle-orm";
import { getDb } from "./db";
import { auditLog } from "./db/schema";
import type { Purchase } from "./buying";
import type { Thread } from "./buying-store";

export type Stage = "waiting" | "decision" | "payment" | "placed" | "closed";

export function stage(p: Purchase): Stage {
  if (p.phase === "decision") return "decision";
  if (["approved", "method", "pay"].includes(p.phase)) return "payment";
  if (p.phase === "placed") return "placed";
  if (p.phase === "denied" || p.phase === "failed") return "closed";
  return "waiting";
}

export type Event = { entityId: string; action: string; createdAt: string; price?: number };

export function purchaseEvents(orgId: string): Event[] {
  return getDb().select({
    entityId: auditLog.entityId, action: auditLog.action, detail: auditLog.detail, createdAt: auditLog.createdAt,
  }).from(auditLog)
    .where(and(eq(auditLog.orgId, orgId), eq(auditLog.entityType, "purchase"), like(auditLog.action, "purchase.%")))
    .orderBy(asc(auditLog.createdAt)).all()
    .map(({ detail, ...e }) => {
      let price: unknown;
      try { price = JSON.parse(detail).price; } catch { /* Older rows carry no price. */ }
      return { ...e, price: Number.isSafeInteger(price) && (price as number) > 0 ? price as number : undefined };
    });
}

/** Every distinct price the supplier stated, in order, from the audit trail. */
export function offerHistory(events: Event[], p: Purchase) {
  const offers: number[] = [];
  for (const e of events) {
    if (e.action !== "purchase.reply" || !e.price || offers.at(-1) === e.price) continue;
    offers.push(e.price);
  }
  if (p.price && offers.at(-1) !== p.price) offers.push(p.price);
  return offers;
}

export function overview(rows: Thread[], events: Event[]) {
  const byThread = new Map<string, Event[]>();
  for (const e of events) byThread.set(e.entityId, [...(byThread.get(e.entityId) ?? []), e]);
  const counts: Record<Stage, number> = { waiting: 0, decision: 0, payment: 0, placed: 0, closed: 0 };
  const spend = new Map<string, { name: string; total: number; orders: number }>();
  let mrpValue = 0;
  let paid = 0;
  const placed: { id: string; material: string; supplier: string; mrp: number; paid: number; when: string }[] = [];
  const journeys = rows.map(row => {
    const p = row.data;
    counts[stage(p)]++;
    const history = byThread.get(row.id) ?? [];
    const offers = offerHistory(history, p);
    if (p.phase === "placed" && p.price) {
      const total = p.price * p.quantity;
      const key = p.email.toLowerCase();
      const s = spend.get(key) ?? { name: p.supplier, total: 0, orders: 0 };
      spend.set(key, { ...s, total: s.total + total, orders: s.orders + 1 });
      mrpValue += p.mrp * p.quantity;
      paid += total;
      placed.push({ id: row.id, material: p.material, supplier: p.supplier, mrp: p.mrp * p.quantity, paid: total,
        when: history.at(-1)?.createdAt ?? row.updatedAt });
    }
    return { id: row.id, p, offers, stage: stage(p), started: history[0]?.createdAt ?? row.updatedAt };
  });
  return {
    counts, mrpValue, paid, placed,
    spend: [...spend.entries()].map(([id, s]) => ({ id, ...s })).sort((a, b) => b.total - a.total),
    journeys: journeys.filter(j => j.offers.length && j.stage !== "closed").slice(0, 6),
    activity: events.slice(-8).reverse(),
    names: new Map(rows.map(r => [r.id, r.data.material + " · " + r.data.supplier])),
  };
}

export const eventLabel: Record<string, string> = {
  "purchase.requested": "Price request created",
  "purchase.sent": "Email sent to supplier",
  "purchase.reply": "Supplier replied",
  "purchase.confirm": "You confirmed the price",
  "purchase.deny": "You declined",
  "purchase.payment_request": "Asked for payment details",
  "purchase.paid": "Payment done · order placed",
  "purchase.send_unconfirmed": "Email send unconfirmed",
};

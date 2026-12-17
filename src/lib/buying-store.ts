import { and, desc, eq } from "drizzle-orm";
import { getDb } from "./db";
import { buyingThreads as threads } from "./db/schema";
import type { SessionUser } from "./session";
import type { Purchase } from "./buying";
import { writeAudit } from "./audit";

export type Thread = typeof threads.$inferSelect;

export function purchases(orgId: string) {
  return getDb().select().from(threads).where(eq(threads.orgId, orgId)).orderBy(desc(threads.updatedAt)).all();
}

export function savePurchase(user: SessionUser, row: Thread, data: Purchase, event: string) {
  if (user.role === "viewer" || user.orgId !== row.orgId) return;
  const next = { ...row, data, revision: row.revision + 1, updatedAt: new Date().toISOString() };
  return getDb().transaction(tx => {
    const result = row.revision === 0
      ? tx.insert(threads).values(next).onConflictDoNothing().run()
      : tx.update(threads).set({ data, revision: next.revision, updatedAt: next.updatedAt })
        .where(and(eq(threads.orgId, user.orgId), eq(threads.id, row.id), eq(threads.revision, row.revision))).run();
    if (!result.changes) return;
    writeAudit(tx, { orgId: user.orgId, userId: user.id, entityType: "purchase", entityId: row.id,
      action: "purchase." + event, detail: { phase: data.phase, rounds: data.rounds, price: data.price } });
    return next;
  });
}

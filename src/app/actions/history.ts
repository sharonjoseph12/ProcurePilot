"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { getDb } from "@/lib/db";
import { priceHistory } from "@/lib/db/schema";
import { writeAudit } from "@/lib/audit";
import { normalizeProductKey, parseRupeesToPaise } from "@/lib/money";
import { priceRows } from "@/lib/imports";

export async function importHistory(input: unknown) {
  const user = await requireUser();
  if (user.role !== "owner" && user.role !== "buyer") return { error: "Buyer access required." };
  const result = priceRows.safeParse(input);
  if (!result.success) return { error: "Review the file and try again." };
  const createdAt = new Date().toISOString();
  const added = getDb().transaction(tx => {
    let count = 0;
    for (const { price, ...row } of result.data) {
      const id = randomUUID();
      const changes = tx.insert(priceHistory).values({
        ...row, id, createdAt, orgId: user.orgId, createdBy: user.id, productKey: normalizeProductKey(row.product),
        unitPaise: parseRupeesToPaise(price)!,
      }).onConflictDoNothing().run().changes;
      if (!changes) continue;
      count++;
      writeAudit(tx, { orgId: user.orgId, userId: user.id, entityId: id, entityType: "price_history",
        action: "price_history.import", detail: { product: row.product, unit: row.unit, date: row.date } });
    }
    return count;
  });
  revalidatePath("/app", "layout");
  return { added };
}

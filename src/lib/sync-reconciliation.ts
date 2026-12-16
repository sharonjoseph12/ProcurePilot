import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { Db } from "./db";
import { deliveries, inspections, invoices, reconciliations, type PurchaseOrder } from "./db/schema";
import { recordNotification } from "./notifications";
import { reconcilePurchaseOrder } from "./purchase";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export function syncReconciliation(tx: Tx, orgId: string, po: PurchaseOrder) {
  const deliveryRows = tx
    .select()
    .from(deliveries)
    .where(and(eq(deliveries.orgId, orgId), eq(deliveries.poId, po.id)))
    .all();
  const inspectionRows = tx
    .select()
    .from(inspections)
    .where(and(eq(inspections.orgId, orgId), eq(inspections.poId, po.id)))
    .all();
  const invoiceRows = tx
    .select()
    .from(invoices)
    .where(and(eq(invoices.orgId, orgId), eq(invoices.poId, po.id)))
    .all();

  const summary = reconcilePurchaseOrder({
    poQuantity: po.quantity,
    poTotalPaise: po.totalPaise,
    poStatus: po.status,
    promisedDeliveryDate: po.promisedDeliveryDate,
    deliveries: deliveryRows,
    inspections: inspectionRows,
    invoices: invoiceRows,
    alreadyResolved: false,
  });

  const now = new Date().toISOString();
  const existing = tx
    .select({ id: reconciliations.id })
    .from(reconciliations)
    .where(and(eq(reconciliations.orgId, orgId), eq(reconciliations.poId, po.id)))
    .get();

  if (existing) {
    tx.update(reconciliations)
      .set({
        status: summary.status,
        orderedQuantity: summary.orderedQuantity,
        receivedQuantity: summary.receivedQuantity,
        acceptedQuantity: summary.acceptedQuantity,
        defectiveQuantity: summary.defectiveQuantity,
        invoicedQuantity: summary.invoicedQuantity,
        poTotalPaise: summary.poTotalPaise,
        invoicedTotalPaise: summary.invoicedTotalPaise,
        overbilledPaise: summary.overbilledPaise,
        flagsJson: JSON.stringify(summary.flags),
        resolvedBy: null,
        resolvedAt: null,
        resolutionNote: "",
        updatedAt: now,
      })
      .where(and(eq(reconciliations.orgId, orgId), eq(reconciliations.id, existing.id)))
      .run();
  } else {
    tx.insert(reconciliations)
      .values({
        id: randomUUID(),
        orgId,
        poId: po.id,
        status: summary.status,
        orderedQuantity: summary.orderedQuantity,
        receivedQuantity: summary.receivedQuantity,
        acceptedQuantity: summary.acceptedQuantity,
        defectiveQuantity: summary.defectiveQuantity,
        invoicedQuantity: summary.invoicedQuantity,
        poTotalPaise: summary.poTotalPaise,
        invoicedTotalPaise: summary.invoicedTotalPaise,
        overbilledPaise: summary.overbilledPaise,
        flagsJson: JSON.stringify(summary.flags),
        updatedAt: now,
      })
      .run();
  }

  if (summary.status === "discrepancy_open") {
    recordNotification(tx, {
      orgId,
      recipientRole: "all",
      kind: "discrepancy",
      title: `Discrepancy opened on ${po.poNumber}`,
      body:
        summary.flags[0]?.message ??
        "Four-way reconciliation flagged a quantity or billing variance.",
      linkUrl: `/app/orders/${po.id}`,
      entityType: "purchase_order",
      entityId: po.id,
      dedupeKey: `discrepancy:po:${po.id}`,
      refreshOnConflict: true,
    });
  }

  return summary;
}

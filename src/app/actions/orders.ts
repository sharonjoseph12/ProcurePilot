"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, count, eq, like } from "drizzle-orm";
import { actionError, type ActionState } from "@/lib/action-state";
import { writeAudit } from "@/lib/audit";
import { getDb, type Db } from "@/lib/db";
import {
  deliveries,
  documentUploads,
  inspections,
  invoices,
  negotiations,
  organizations,
  purchaseOrders,
  reconciliations,
  requirements,
  type PurchaseOrder,
} from "@/lib/db/schema";
import { formatINR, todayIST } from "@/lib/format";
import { recordNotification } from "@/lib/notifications";
import {
  computeInvoiceTotal,
  formatPoNumber,
  reconcilePurchaseOrder,
} from "@/lib/purchase";
import { requireUser } from "@/lib/session";
import {
  createPurchaseOrderSchema,
  deliverySchema,
  inspectionSchema,
  invoiceSchema,
  parseForm,
  poActionSchema,
  reconcileResolveSchema,
  updatePurchaseOrderSchema,
} from "@/lib/validation";

function revalidateOrderPaths(
  poId: string,
  requirementId: string,
  supplierId: string,
  negotiationId: string,
) {
  revalidatePath("/app");
  revalidatePath("/app/orders");
  revalidatePath(`/app/orders/${poId}`);
  revalidatePath("/app/requirements");
  revalidatePath(`/app/requirements/${requirementId}`);
  revalidatePath(`/app/suppliers/${supplierId}`);
  revalidatePath(`/app/negotiations/${negotiationId}`);
  revalidatePath("/app/inbox");
}

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

function syncReconciliation(tx: Tx, orgId: string, po: PurchaseOrder) {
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
      .where(eq(reconciliations.id, existing.id))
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

export async function createPurchaseOrder(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") {
    return actionError("Viewers cannot create purchase orders.");
  }

  const parsed = parseForm(createPurchaseOrderSchema, formData);
  if (!parsed.ok) return parsed;

  const db = getDb();
  const negotiation = db
    .select()
    .from(negotiations)
    .where(
      and(
        eq(negotiations.orgId, user.orgId),
        eq(negotiations.id, parsed.data.negotiationId),
      ),
    )
    .get();
  if (!negotiation) return actionError("Negotiation not found.");
  if (negotiation.status !== "agreed") {
    return actionError("Approve the negotiation agreement before generating a purchase order.");
  }

  const existing = db
    .select({ id: purchaseOrders.id })
    .from(purchaseOrders)
    .where(
      and(
        eq(purchaseOrders.orgId, user.orgId),
        eq(purchaseOrders.negotiationId, negotiation.id),
      ),
    )
    .get();
  if (existing) {
    redirect(`/app/orders/${existing.id}`);
  }

  const requirement = db
    .select()
    .from(requirements)
    .where(
      and(
        eq(requirements.orgId, user.orgId),
        eq(requirements.id, negotiation.requirementId),
      ),
    )
    .get();
  if (!requirement) return actionError("Requirement not found.");
  if (requirement.status === "cancelled" || requirement.status === "closed") {
    return actionError("Cannot create a purchase order for a closed or cancelled requirement.");
  }

  const id = randomUUID();
  const now = new Date().toISOString();
  const year = Number(todayIST().slice(0, 4));
  const promisedDeliveryDate =
    parsed.data.promisedDeliveryDate ?? requirement.deliveryBy;
  const deliveryLocation =
    parsed.data.deliveryLocation || requirement.deliveryLocation;

  db.transaction((tx) => {
    const existingYearCount =
      tx
        .select({ value: count() })
        .from(purchaseOrders)
        .where(
          and(
            eq(purchaseOrders.orgId, user.orgId),
            like(purchaseOrders.poNumber, `PO-${year}-%`),
          ),
        )
        .get()?.value ?? 0;
    const poNumber = formatPoNumber(year, existingYearCount + 1);

    tx.insert(purchaseOrders)
      .values({
        id,
        orgId: user.orgId,
        negotiationId: negotiation.id,
        requirementId: requirement.id,
        supplierId: negotiation.supplierId,
        poNumber,
        status: "draft",
        productName: requirement.productName,
        productKey: requirement.productKey,
        specs: requirement.specs,
        quantity: requirement.quantity,
        unit: requirement.unit,
        unitPricePaise: negotiation.currentUnitPricePaise,
        gstRateBp: negotiation.currentGstRateBp,
        gstIncluded: negotiation.currentGstIncluded,
        transportPaise: negotiation.currentTransportPaise,
        packagingPaise: negotiation.currentPackagingPaise,
        otherPaise: negotiation.currentOtherPaise,
        gstPaise: negotiation.currentGstPaise,
        totalPaise: negotiation.currentLandedTotalPaise,
        landedUnitPaise: negotiation.currentLandedUnitPaise,
        paymentTerms: negotiation.currentPaymentTerms,
        qualityTerms: requirement.qualityNotes,
        deliveryLocation,
        promisedDeliveryDate,
        notes: parsed.data.notes,
        createdBy: user.id,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    tx.insert(reconciliations)
      .values({
        id: randomUUID(),
        orgId: user.orgId,
        poId: id,
        status: "matched",
        orderedQuantity: requirement.quantity,
        receivedQuantity: 0,
        acceptedQuantity: 0,
        defectiveQuantity: 0,
        invoicedQuantity: 0,
        poTotalPaise: negotiation.currentLandedTotalPaise,
        invoicedTotalPaise: 0,
        overbilledPaise: 0,
        flagsJson: "[]",
        updatedAt: now,
      })
      .run();

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "po.create",
      entityType: "purchase_order",
      entityId: id,
      detail: {
        poNumber,
        negotiationId: negotiation.id,
        totalPaise: negotiation.currentLandedTotalPaise,
      },
    });
  });

  revalidateOrderPaths(id, requirement.id, negotiation.supplierId, negotiation.id);
  redirect(`/app/orders/${id}`);
}

export async function updatePurchaseOrderDetails(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") {
    return actionError("Viewers cannot edit purchase orders.");
  }

  const parsed = parseForm(updatePurchaseOrderSchema, formData);
  if (!parsed.ok) return parsed;

  const db = getDb();
  const po = db
    .select()
    .from(purchaseOrders)
    .where(and(eq(purchaseOrders.orgId, user.orgId), eq(purchaseOrders.id, parsed.data.poId)))
    .get();
  if (!po) return actionError("Purchase order not found.");
  if (po.status !== "draft" && po.status !== "awaiting_approval") {
    return actionError("Only draft or awaiting-approval POs can be edited directly.");
  }

  const now = new Date().toISOString();
  db.transaction((tx) => {
    tx.update(purchaseOrders)
      .set({
        promisedDeliveryDate: parsed.data.promisedDeliveryDate,
        deliveryLocation: parsed.data.deliveryLocation,
        notes: parsed.data.notes,
        updatedAt: now,
      })
      .where(eq(purchaseOrders.id, po.id))
      .run();

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "po.update",
      entityType: "purchase_order",
      entityId: po.id,
      detail: {
        promisedDeliveryDate: parsed.data.promisedDeliveryDate,
        deliveryLocation: parsed.data.deliveryLocation,
      },
    });
  });

  revalidateOrderPaths(po.id, po.requirementId, po.supplierId, po.negotiationId);
  redirect(`/app/orders/${po.id}`);
}

export async function advancePurchaseOrderStatus(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") {
    return actionError("Viewers cannot change purchase order status.");
  }

  const parsed = parseForm(poActionSchema, formData);
  if (!parsed.ok) return parsed;

  const db = getDb();
  const po = db
    .select()
    .from(purchaseOrders)
    .where(and(eq(purchaseOrders.orgId, user.orgId), eq(purchaseOrders.id, parsed.data.poId)))
    .get();
  if (!po) return actionError("Purchase order not found.");

  const org = db
    .select()
    .from(organizations)
    .where(eq(organizations.id, user.orgId))
    .get();
  const threshold = org?.approvalThresholdPaise ?? 0;
  const now = new Date().toISOString();
  const actionKind = parsed.data.action;

  let nextStatus = po.status;
  let approvedBy = po.approvedBy;
  let approvedAt = po.approvedAt;
  let issuedAt = po.issuedAt;
  let acknowledgedAt = po.acknowledgedAt;
  let completedAt = po.completedAt;

  if (actionKind === "issue") {
    if (po.status !== "draft") return actionError("Only draft POs can be issued.");
    if (threshold > 0 && po.totalPaise >= threshold && user.role !== "owner") {
      nextStatus = "awaiting_approval";
    } else {
      nextStatus = "sent";
      approvedBy = user.id;
      approvedAt = now;
      issuedAt = now;
    }
  } else if (actionKind === "approve") {
    if (po.status !== "awaiting_approval") {
      return actionError("Only awaiting-approval POs can be approved.");
    }
    if (user.role !== "owner") {
      return actionError("Only an owner can approve PO issuance at or above the threshold.");
    }
    nextStatus = "sent";
    approvedBy = user.id;
    approvedAt = now;
    issuedAt = now;
  } else if (actionKind === "acknowledge") {
    if (po.status !== "sent") {
      return actionError("Only sent POs can be marked acknowledged.");
    }
    nextStatus = "acknowledged";
    acknowledgedAt = now;
  } else if (actionKind === "complete") {
    if (
      po.status !== "sent" &&
      po.status !== "acknowledged" &&
      po.status !== "partially_delivered"
    ) {
      return actionError("Issued or partially delivered POs only can be completed.");
    }
    const rec = db
      .select()
      .from(reconciliations)
      .where(and(eq(reconciliations.orgId, user.orgId), eq(reconciliations.poId, po.id)))
      .get();
    if (!rec || rec.receivedQuantity <= 0) {
      return actionError("Record at least one delivery receipt before completing this PO.");
    }
    if (rec.status === "discrepancy_open") {
      return actionError(
        "Resolve open four-way reconciliation discrepancies before completing this PO.",
      );
    }
    nextStatus = "completed";
    completedAt = now;
  } else if (actionKind === "cancel") {
    if (po.status === "completed" || po.status === "cancelled") {
      return actionError(`Cannot cancel a ${po.status} PO.`);
    }
    if (
      po.status !== "draft" &&
      po.status !== "awaiting_approval" &&
      user.role !== "owner"
    ) {
      return actionError("Only an owner can cancel an already-issued PO.");
    }
    nextStatus = "cancelled";
  }

  db.transaction((tx) => {
    tx.update(purchaseOrders)
      .set({
        status: nextStatus,
        approvedBy,
        approvedAt,
        issuedAt,
        acknowledgedAt,
        completedAt,
        updatedAt: now,
      })
      .where(eq(purchaseOrders.id, po.id))
      .run();

    if (nextStatus === "completed") {
      tx.update(requirements)
        .set({ status: "closed", updatedAt: now })
        .where(
          and(
            eq(requirements.id, po.requirementId),
            eq(requirements.status, "approved"),
          ),
        )
        .run();
    }

    if (nextStatus === "awaiting_approval") {
      recordNotification(tx, {
        orgId: user.orgId,
        recipientRole: "owner",
        kind: "approval_needed",
        title: `PO approval needed: ${po.poNumber}`,
        body: `Purchase order total ${formatINR(po.totalPaise)} is at or above the organization approval threshold.`,
        linkUrl: `/app/orders/${po.id}`,
        entityType: "purchase_order",
        entityId: po.id,
        dedupeKey: `approval_needed:po:${po.id}`,
        refreshOnConflict: true,
      });
    }

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "po.status",
      entityType: "purchase_order",
      entityId: po.id,
      detail: { from: po.status, to: nextStatus, action: actionKind },
    });
  });

  revalidateOrderPaths(po.id, po.requirementId, po.supplierId, po.negotiationId);
  redirect(`/app/orders/${po.id}`);
}

export async function recordDelivery(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") {
    return actionError("Viewers cannot record deliveries.");
  }

  const parsed = parseForm(deliverySchema, formData);
  if (!parsed.ok) return parsed;

  const data = parsed.data;
  if (data.receivedQuantity === 0 && !data.delayReported) {
    return actionError("Enter received units or mark delay reported.");
  }

  const db = getDb();
  const po = db
    .select()
    .from(purchaseOrders)
    .where(and(eq(purchaseOrders.orgId, user.orgId), eq(purchaseOrders.id, data.poId)))
    .get();
  if (!po) return actionError("Purchase order not found.");
  if (
    po.status === "draft" ||
    po.status === "awaiting_approval" ||
    po.status === "cancelled" ||
    po.status === "completed"
  ) {
    return actionError(`Cannot record delivery on a ${po.status} PO.`);
  }

  const existingDeliveries = db
    .select({ receivedQuantity: deliveries.receivedQuantity })
    .from(deliveries)
    .where(and(eq(deliveries.orgId, user.orgId), eq(deliveries.poId, po.id)))
    .all();
  const alreadyReceived = existingDeliveries.reduce(
    (sum, item) => sum + item.receivedQuantity,
    0,
  );
  const expectedQuantity = Math.max(0, po.quantity - alreadyReceived);
  const cumulative = alreadyReceived + data.receivedQuantity;
  const status =
    data.receivedQuantity === 0 && data.delayReported
      ? "delayed"
      : cumulative < po.quantity
        ? "partial"
        : "received";

  const id = randomUUID();
  const now = new Date().toISOString();

  db.transaction((tx) => {
    tx.insert(deliveries)
      .values({
        id,
        orgId: user.orgId,
        poId: po.id,
        expectedQuantity,
        receivedQuantity: data.receivedQuantity,
        actualDeliveryDate: data.actualDeliveryDate,
        status,
        delayReported: data.delayReported,
        revisedDeliveryDate: data.revisedDeliveryDate,
        notes: data.notes,
        recordedBy: user.id,
        createdAt: now,
      })
      .run();

    const nextPoStatus =
      data.receivedQuantity > 0 &&
      (po.status === "sent" || po.status === "acknowledged")
        ? "partially_delivered"
        : po.status;

    const updatedPo = tx
      .update(purchaseOrders)
      .set({
        status: nextPoStatus,
        updatedAt: now,
      })
      .where(eq(purchaseOrders.id, po.id))
      .returning()
      .get();

    if (updatedPo) syncReconciliation(tx, user.orgId, updatedPo);

    if (status === "delayed" || data.delayReported) {
      recordNotification(tx, {
        orgId: user.orgId,
        recipientRole: "all",
        kind: "delay",
        title: `Delivery delay reported on ${po.poNumber}`,
        body: data.revisedDeliveryDate
          ? `Revised delivery date set to ${data.revisedDeliveryDate}.`
          : `Delivery delay reported on ${data.actualDeliveryDate}.`,
        linkUrl: `/app/orders/${po.id}`,
        entityType: "delivery",
        entityId: id,
        dedupeKey: `delay:delivery:${id}`,
      });
    }

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "delivery.create",
      entityType: "delivery",
      entityId: id,
      detail: {
        poId: po.id,
        receivedQuantity: data.receivedQuantity,
        delayReported: data.delayReported,
        actualDeliveryDate: data.actualDeliveryDate,
      },
    });
  });

  revalidateOrderPaths(po.id, po.requirementId, po.supplierId, po.negotiationId);
  redirect(`/app/orders/${po.id}`);
}

export async function recordInspection(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") {
    return actionError("Viewers cannot record quality inspections.");
  }

  const parsed = parseForm(inspectionSchema, formData);
  if (!parsed.ok) return parsed;

  const data = parsed.data;
  const db = getDb();
  const po = db
    .select()
    .from(purchaseOrders)
    .where(and(eq(purchaseOrders.orgId, user.orgId), eq(purchaseOrders.id, data.poId)))
    .get();
  if (!po) return actionError("Purchase order not found.");
  if (
    po.status === "draft" ||
    po.status === "awaiting_approval" ||
    po.status === "cancelled"
  ) {
    return actionError(`Cannot inspect a ${po.status} PO.`);
  }

  const receivedTotal = db
    .select({ receivedQuantity: deliveries.receivedQuantity })
    .from(deliveries)
    .where(and(eq(deliveries.orgId, user.orgId), eq(deliveries.poId, po.id)))
    .all()
    .reduce((sum, row) => sum + row.receivedQuantity, 0);
  const inspectedTotal = db
    .select({ inspectedQuantity: inspections.inspectedQuantity })
    .from(inspections)
    .where(and(eq(inspections.orgId, user.orgId), eq(inspections.poId, po.id)))
    .all()
    .reduce((sum, row) => sum + row.inspectedQuantity, 0);

  if (receivedTotal === 0) {
    return actionError("Record a delivery before inspecting goods.");
  }
  if (inspectedTotal + data.inspectedQuantity > receivedTotal) {
    return actionError(
      `Only ${receivedTotal - inspectedTotal} received unit${
        receivedTotal - inspectedTotal === 1 ? "" : "s"
      } remain uninspected.`,
      { inspectedQuantity: "Exceeds received units not yet inspected." },
    );
  }

  let deliveryId: string | null = null;
  if (data.deliveryId) {
    const del = db
      .select({ id: deliveries.id })
      .from(deliveries)
      .where(
        and(
          eq(deliveries.orgId, user.orgId),
          eq(deliveries.poId, po.id),
          eq(deliveries.id, data.deliveryId),
        ),
      )
      .get();
    if (!del) return actionError("Selected delivery receipt not found.");
    deliveryId = del.id;
  }

  const status =
    data.defectiveQuantity === 0 && data.acceptedQuantity === data.inspectedQuantity
      ? "passed"
      : data.acceptedQuantity > 0
        ? "partial_pass"
        : "failed";

  const id = randomUUID();
  const now = new Date().toISOString();

  db.transaction((tx) => {
    tx.insert(inspections)
      .values({
        id,
        orgId: user.orgId,
        poId: po.id,
        deliveryId,
        inspectedQuantity: data.inspectedQuantity,
        acceptedQuantity: data.acceptedQuantity,
        defectiveQuantity: data.defectiveQuantity,
        status,
        defectNotes: data.defectNotes,
        inspectorName: data.inspectorName,
        inspectedAt: data.inspectedAt,
        createdBy: user.id,
        createdAt: now,
      })
      .run();

    syncReconciliation(tx, user.orgId, po);

    const docId = String(formData.get("documentId") ?? "").trim();
    if (docId) {
      tx.update(documentUploads)
        .set({
          status: "confirmed",
          linkedEntityType: "inspection",
          linkedEntityId: id,
          poId: po.id,
          updatedAt: now,
        })
        .where(and(eq(documentUploads.orgId, user.orgId), eq(documentUploads.id, docId)))
        .run();
    }

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "inspection.create",
      entityType: "inspection",
      entityId: id,
      detail: {
        poId: po.id,
        inspectedQuantity: data.inspectedQuantity,
        acceptedQuantity: data.acceptedQuantity,
        defectiveQuantity: data.defectiveQuantity,
      },
    });
  });

  revalidateOrderPaths(po.id, po.requirementId, po.supplierId, po.negotiationId);
  redirect(`/app/orders/${po.id}`);
}

export async function recordInvoice(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") {
    return actionError("Viewers cannot record supplier invoices.");
  }

  const parsed = parseForm(invoiceSchema, formData);
  if (!parsed.ok) return parsed;

  const data = parsed.data;
  const db = getDb();
  const po = db
    .select()
    .from(purchaseOrders)
    .where(and(eq(purchaseOrders.orgId, user.orgId), eq(purchaseOrders.id, data.poId)))
    .get();
  if (!po) return actionError("Purchase order not found.");
  if (
    po.status === "draft" ||
    po.status === "awaiting_approval" ||
    po.status === "cancelled"
  ) {
    return actionError(`Cannot record an invoice on a ${po.status} PO.`);
  }

  const duplicate = db
    .select({ id: invoices.id })
    .from(invoices)
    .where(
      and(
        eq(invoices.orgId, user.orgId),
        eq(invoices.supplierId, po.supplierId),
        eq(invoices.invoiceNumber, data.invoiceNumber),
      ),
    )
    .get();
  if (duplicate) {
    return actionError(
      `Duplicate invoice detected: ${data.invoiceNumber} is already recorded for this supplier.`,
      { invoiceNumber: "Duplicate invoice number for this supplier." },
    );
  }

  const invoicedTotalPaise = computeInvoiceTotal(
    data.invoicedQuantity,
    data.invoicedUnitPrice,
    data.invoicedTax,
    data.invoicedExtras,
  );
  const id = randomUUID();
  const now = new Date().toISOString();

  db.transaction((tx) => {
    tx.insert(invoices)
      .values({
        id,
        orgId: user.orgId,
        poId: po.id,
        supplierId: po.supplierId,
        invoiceNumber: data.invoiceNumber,
        invoiceDate: data.invoiceDate,
        invoicedQuantity: data.invoicedQuantity,
        invoicedUnitPaise: data.invoicedUnitPrice,
        invoicedTaxPaise: data.invoicedTax,
        invoicedExtrasPaise: data.invoicedExtras,
        invoicedTotalPaise,
        notes: data.notes,
        createdBy: user.id,
        createdAt: now,
      })
      .run();

    syncReconciliation(tx, user.orgId, po);

    const docId = String(formData.get("documentId") ?? "").trim();
    if (docId) {
      tx.update(documentUploads)
        .set({
          status: "confirmed",
          linkedEntityType: "invoice",
          linkedEntityId: id,
          poId: po.id,
          updatedAt: now,
        })
        .where(and(eq(documentUploads.orgId, user.orgId), eq(documentUploads.id, docId)))
        .run();
    }

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "invoice.create",
      entityType: "invoice",
      entityId: id,
      detail: {
        poId: po.id,
        invoiceNumber: data.invoiceNumber,
        invoicedQuantity: data.invoicedQuantity,
        invoicedTotalPaise,
      },
    });
  });

  revalidateOrderPaths(po.id, po.requirementId, po.supplierId, po.negotiationId);
  redirect(`/app/orders/${po.id}`);
}

export async function resolveReconciliation(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") {
    return actionError("Viewers cannot resolve discrepancies.");
  }

  const parsed = parseForm(reconcileResolveSchema, formData);
  if (!parsed.ok) return parsed;

  const db = getDb();
  const po = db
    .select()
    .from(purchaseOrders)
    .where(and(eq(purchaseOrders.orgId, user.orgId), eq(purchaseOrders.id, parsed.data.poId)))
    .get();
  if (!po) return actionError("Purchase order not found.");

  const rec = db
    .select()
    .from(reconciliations)
    .where(and(eq(reconciliations.orgId, user.orgId), eq(reconciliations.poId, po.id)))
    .get();
  if (!rec) return actionError("Reconciliation record not found.");
  if (rec.status !== "discrepancy_open") {
    return actionError("No open discrepancy to resolve.");
  }

  const now = new Date().toISOString();
  db.transaction((tx) => {
    tx.update(reconciliations)
      .set({
        status: "resolved",
        resolutionNote: parsed.data.resolutionNote,
        resolvedBy: user.id,
        resolvedAt: now,
        updatedAt: now,
      })
      .where(eq(reconciliations.id, rec.id))
      .run();

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "reconciliation.resolve",
      entityType: "reconciliation",
      entityId: rec.id,
      detail: { poId: po.id, note: parsed.data.resolutionNote },
    });
  });

  revalidateOrderPaths(po.id, po.requirementId, po.supplierId, po.negotiationId);
  redirect(`/app/orders/${po.id}`);
}

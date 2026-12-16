import { and, asc, count, desc, eq, gt, inArray, isNotNull, isNull, ne, notInArray, sql } from "drizzle-orm";
import { getTableColumns } from "drizzle-orm";
import { getDb } from "./db";
import {
  auditLog,
  priceHistory,
  deliveries,
  documentUploads,
  inboundMessages,
  inspections,
  invitations,
  invoices,
  negotiationRounds,
  negotiations,
  notifications,
  outboundMessages,
  outreach,
  outreachFollowUps,
  organizations,
  purchaseOrders,
  quotes,
  reconciliations,
  requirements,
  sessions,
  suppliers,
  systemEvents,
  users,
  type Role,
} from "./db/schema";
import { buyerOutcomes } from "./buyer-outcomes";
import { todayIST } from "./format";
import { parseCreditDays, type PastSupplierNegotiation } from "./negotiation";
import { computeVerifiedSupplierMetrics } from "./purchase";

const quoteCount = sql<number>`(
  select count(*) from quotes
  where quotes.requirement_id = requirements.id
)`;

export function getOrganization(orgId: string) {
  return getDb()
    .select()
    .from(organizations)
    .where(eq(organizations.id, orgId))
    .get();
}

export function getRequirements(orgId: string, limit?: number) {
  const query = getDb()
    .select({ ...getTableColumns(requirements), quoteCount })
    .from(requirements)
    .where(eq(requirements.orgId, orgId))
    .orderBy(desc(requirements.createdAt));
  return limit ? query.limit(limit).all() : query.all();
}

export function getRequirement(orgId: string, id: string) {
  return getDb()
    .select()
    .from(requirements)
    .where(and(eq(requirements.orgId, orgId), eq(requirements.id, id)))
    .get();
}

export function getQuotesForRequirement(orgId: string, requirementId: string) {
  return getDb()
    .select({
      ...getTableColumns(quotes),
      supplierName: suppliers.name,
      supplierVerification: suppliers.verification,
    })
    .from(quotes)
    .innerJoin(suppliers, and(eq(suppliers.orgId, orgId), eq(suppliers.id, quotes.supplierId)))
    .where(and(eq(quotes.orgId, orgId), eq(quotes.requirementId, requirementId)))
    .orderBy(quotes.landedUnitPaise)
    .all();
}

export function getBenchmarkObservations(orgId: string, productKey: string, unit?: string) {
  return getBenchmarkEvidence(orgId, productKey, unit).map(({unitPaise, date}) => ({unitPaise, date}));
}

export function getBenchmarkEvidence(orgId: string, productKey: string, unit?: string) {
  const db = getDb();
  const quoteRows = db
    .select({
      quoteId: quotes.id,
      supplier: suppliers.name,
      requirementId: requirements.id,
      unitPaise: quotes.landedUnitPaise,
      date: quotes.createdAt,
    })
    .from(quotes)
    .innerJoin(suppliers, and(eq(suppliers.id, quotes.supplierId), eq(suppliers.orgId, orgId)))
    .innerJoin(requirements, eq(requirements.id, quotes.requirementId))
    .where(
      and(
        eq(quotes.orgId, orgId),
        eq(requirements.productKey, productKey),
        eq(requirements.orgId, orgId),
        unit ? eq(sql`lower(${requirements.unit})`, unit.toLowerCase()) : undefined,
        ne(requirements.status, "cancelled"),
      ),
    )
    .all();

  const poRows = db
    .select({
      quoteId: negotiations.quoteId,
      unitPaise: purchaseOrders.landedUnitPaise,
      date: sql<string>`coalesce(${purchaseOrders.issuedAt}, ${purchaseOrders.createdAt})`,
      orderId: purchaseOrders.id,
      poNumber: purchaseOrders.poNumber,
    })
    .from(purchaseOrders)
    .innerJoin(negotiations, eq(negotiations.id, purchaseOrders.negotiationId))
    .where(
      and(
        eq(purchaseOrders.orgId, orgId),
        eq(purchaseOrders.productKey, productKey),
        eq(negotiations.orgId, orgId),
        unit ? eq(sql`lower(${purchaseOrders.unit})`, unit.toLowerCase()) : undefined,
        sql`${purchaseOrders.status} in ('sent','acknowledged','partially_delivered','completed')`,
      ),
    )
    .all();

  const imported = unit ? db.select({unitPaise: priceHistory.unitPaise, date: priceHistory.date, supplier: priceHistory.supplier})
    .from(priceHistory).where(and(eq(priceHistory.orgId, orgId), eq(priceHistory.productKey, productKey),
      eq(priceHistory.unit, unit.toLowerCase()))).all() : [];
  const poByQuote = new Map(poRows.map((p) => [p.quoteId, p]));
  return [
    ...imported.map(row => ({ ...row, source: "Spreadsheet", href: null })),
    ...quoteRows.map(q => {
      const po = poByQuote.get(q.quoteId);
      return po
        ? { unitPaise: po.unitPaise, date: po.date, supplier: q.supplier, source: po.poNumber, href: `/app/orders/${po.orderId}` }
        : { unitPaise: q.unitPaise, date: q.date, supplier: q.supplier, source: "Quote", href: `/app/requirements/${q.requirementId}#quotes` };
    }),
  ].sort((a,b) => b.date.localeCompare(a.date));
}

export function getSuppliers(orgId: string) {
  return getDb()
    .select()
    .from(suppliers)
    .where(eq(suppliers.orgId, orgId))
    .orderBy(suppliers.name)
    .all();
}

export function getSourcingOrderHistory(orgId: string, productKey: string) {
  if (!productKey) return [];

  return getDb()
    .select({
      supplierId: purchaseOrders.supplierId,
      count: count(),
      firstIssuedAt: sql<string>`min(${purchaseOrders.issuedAt})`,
      lastIssuedAt: sql<string>`max(${purchaseOrders.issuedAt})`,
    })
    .from(purchaseOrders)
    .where(and(
      eq(purchaseOrders.orgId, orgId),
      eq(purchaseOrders.productKey, productKey),
      isNotNull(purchaseOrders.issuedAt),
      inArray(purchaseOrders.status, ["sent", "acknowledged", "partially_delivered", "completed"]),
    ))
    .groupBy(purchaseOrders.supplierId)
    .all();
}

export function getSupplier(orgId: string, id: string) {
  return getDb()
    .select()
    .from(suppliers)
    .where(and(eq(suppliers.orgId, orgId), eq(suppliers.id, id)))
    .get();
}

export function getSupplierQuoteHistory(orgId: string, supplierId: string) {
  return getDb()
    .select({
      ...getTableColumns(quotes),
      requirementTitle: requirements.title,
      requirementId: requirements.id,
      productKey: requirements.productKey,
      specs: requirements.specs,
      unit: requirements.unit,
      quantity: requirements.quantity,
      productName: requirements.productName,
    })
    .from(quotes)
    .innerJoin(requirements, and(eq(requirements.orgId, orgId), eq(requirements.id, quotes.requirementId)))
    .where(and(eq(quotes.orgId, orgId), eq(quotes.supplierId, supplierId)))
    .orderBy(desc(quotes.createdAt))
    .all();
}

export function getSupplierOutreachHistory(orgId: string, supplierId: string) {
  return getDb()
    .select({
      ...getTableColumns(outreach),
      requirementTitle: requirements.title,
      requirementId: requirements.id,
    })
    .from(outreach)
    .innerJoin(requirements, eq(requirements.id, outreach.requirementId))
    .where(and(eq(outreach.orgId, orgId), eq(outreach.supplierId, supplierId)))
    .orderBy(desc(outreach.createdAt))
    .all();
}

export function getSupplierMetrics(orgId: string, supplierId: string) {
  const quoteStats = getDb()
    .select({
      count: count(),
      average: sql<number>`coalesce(avg(${quotes.landedUnitPaise}), 0)`,
    })
    .from(quotes)
    .where(and(eq(quotes.orgId, orgId), eq(quotes.supplierId, supplierId)))
    .get();

  const outreachStats = getDb()
    .select({ status: outreach.status, value: count() })
    .from(outreach)
    .where(and(eq(outreach.orgId, orgId), eq(outreach.supplierId, supplierId)))
    .groupBy(outreach.status)
    .all();

  const byStatus = Object.fromEntries(outreachStats.map((row) => [row.status, row.value]));
  const contacted =
    (byStatus.sent ?? 0) + (byStatus.responded ?? 0) + (byStatus.no_response ?? 0);
  const responded = byStatus.responded ?? 0;

  return {
    quoteCount: quoteStats?.count ?? 0,
    averageLandedUnitPaise: Math.round(quoteStats?.average ?? 0),
    outreachDrafted: byStatus.drafted ?? 0,
    outreachContacted: contacted,
    outreachResponded: responded,
    responseRate: contacted === 0 ? null : Math.round((responded / contacted) * 100),
    deliveryMeasured: false,
    qualityMeasured: false,
  };
}

export function getOutreachForRequirement(orgId: string, requirementId: string) {
  return getDb()
    .select({
      ...getTableColumns(outreach),
      supplierName: suppliers.name,
      supplierPhone: suppliers.phone,
      supplierEmail: suppliers.email,
    })
    .from(outreach)
    .innerJoin(suppliers, and(eq(suppliers.orgId, orgId), eq(suppliers.id, outreach.supplierId)))
    .where(and(eq(outreach.orgId, orgId), eq(outreach.requirementId, requirementId)))
    .orderBy(desc(outreach.createdAt))
    .all();
}

export function getOutreachFollowUpsForRequirement(orgId: string, requirementId: string) {
  return getDb()
    .select({
      ...getTableColumns(outreachFollowUps),
      recorderName: users.name,
    })
    .from(outreachFollowUps)
    .innerJoin(outreach, and(eq(outreach.id, outreachFollowUps.outreachId), eq(outreach.orgId, orgId)))
    .innerJoin(users, and(eq(users.id, outreachFollowUps.recordedBy), eq(users.orgId, orgId)))
    .where(and(eq(outreachFollowUps.orgId, orgId), eq(outreach.requirementId, requirementId)))
    .orderBy(desc(outreachFollowUps.createdAt), desc(outreachFollowUps.id))
    .all();
}

export function getDeliveryQueue(orgId: string) {
  const today = todayIST();
  const openDeliveries = getDb()
    .select({
      id: purchaseOrders.id,
      promisedDeliveryDate: purchaseOrders.promisedDeliveryDate,
      outstanding: sql<number>`${purchaseOrders.quantity} - coalesce(sum(${deliveries.receivedQuantity}), 0)`,
      reportedDelay: sql<number>`coalesce(max(${deliveries.delayReported}), 0)`,
    })
    .from(purchaseOrders)
    .leftJoin(deliveries, and(eq(deliveries.poId, purchaseOrders.id), eq(deliveries.orgId, orgId)))
    .where(and(
      eq(purchaseOrders.orgId, orgId),
      inArray(purchaseOrders.status, ["sent", "acknowledged", "partially_delivered"]),
    ))
    .groupBy(purchaseOrders.id)
    .all();

  const byOrder = new Map<string, {
    status: "expected" | "delayed" | "undated";
    outstanding: number;
    reported: boolean;
  }>();
  let delayed = 0;
  let expected = 0;
  for (const delivery of openDeliveries) {
    const { promisedDeliveryDate, outstanding } = delivery;
    if (outstanding <= 0) continue;
    const reported = delivery.reportedDelay > 0;
    if (reported || (promisedDeliveryDate && promisedDeliveryDate < today)) {
      delayed++;
      byOrder.set(delivery.id, { status: "delayed", outstanding, reported });
    } else {
      if (promisedDeliveryDate) expected++;
      byOrder.set(delivery.id, {
        status: promisedDeliveryDate ? "expected" : "undated", outstanding, reported,
      });
    }
  }
  return { byOrder, delayed, expected };
}

export function getBuyerOutcomes(orgId: string) {
  const db = getDb();
  const inspected = db.select({
    poId: inspections.poId,
    units: sql<number>`sum(${inspections.inspectedQuantity})`.as("inspected_units"),
  }).from(inspections).where(eq(inspections.orgId, orgId)).groupBy(inspections.poId).as("inspected");
  const rows = db.select({
    id: purchaseOrders.id, poNumber: purchaseOrders.poNumber, supplier: suppliers.name,
    product: purchaseOrders.productName, poStatus: purchaseOrders.status,
    quote: quotes.landedTotalPaise, orderedQuantity: purchaseOrders.quantity,
    poTotalPaise: purchaseOrders.totalPaise, status: reconciliations.status,
    receivedQuantity: reconciliations.receivedQuantity,
    inspectedQuantity: sql<number>`coalesce(${inspected.units}, 0)`,
    acceptedQuantity: reconciliations.acceptedQuantity, defectiveQuantity: reconciliations.defectiveQuantity,
    invoicedQuantity: reconciliations.invoicedQuantity, invoicedTotalPaise: reconciliations.invoicedTotalPaise,
  }).from(purchaseOrders)
    .innerJoin(suppliers, and(eq(suppliers.orgId, orgId), eq(suppliers.id, purchaseOrders.supplierId)))
    .innerJoin(reconciliations, and(eq(reconciliations.orgId, orgId), eq(reconciliations.poId, purchaseOrders.id)))
    .leftJoin(inspected, eq(inspected.poId, purchaseOrders.id))
    .leftJoin(negotiations, and(eq(negotiations.orgId, orgId), eq(negotiations.id, purchaseOrders.negotiationId)))
    .leftJoin(quotes, and(eq(quotes.orgId, orgId), eq(quotes.id, negotiations.quoteId),
      eq(quotes.supplierId, purchaseOrders.supplierId), eq(quotes.requirementId, purchaseOrders.requirementId)))
    .where(and(eq(purchaseOrders.orgId, orgId), inArray(purchaseOrders.status,
      ["sent", "acknowledged", "partially_delivered", "completed"])))
    .orderBy(desc(purchaseOrders.completedAt), desc(purchaseOrders.createdAt)).all();
  return buyerOutcomes(rows);
}

export function getDashboard(orgId: string) {
  const db = getDb();
  const active = db
    .select({ value: count() })
    .from(requirements)
    .where(
      and(
        eq(requirements.orgId, orgId),
        sql`${requirements.status} in ('sourcing','quoted','negotiating')`,
      ),
    )
    .get();

  const quoteTotal = db
    .select({ value: count() })
    .from(quotes)
    .where(eq(quotes.orgId, orgId))
    .get();

  const supplierTotal = db
    .select({ value: count() })
    .from(suppliers)
    .where(eq(suppliers.orgId, orgId))
    .get();

  const awaitingReply = db
    .select({ value: count() })
    .from(outreach)
    .innerJoin(requirements, and(eq(requirements.id, outreach.requirementId), eq(requirements.orgId, orgId)))
    .where(and(
      eq(outreach.orgId, orgId),
      eq(outreach.status, "sent"),
      inArray(requirements.status, ["sourcing", "quoted", "negotiating"]),
    ))
    .get();

  const recent = db
    .select({ ...getTableColumns(requirements), quoteCount })
    .from(requirements)
    .where(
      and(
        eq(requirements.orgId, orgId),
        sql`${requirements.status} in ('sourcing','quoted','negotiating','approved')`,
      ),
    )
    .orderBy(desc(requirements.updatedAt))
    .limit(5)
    .all();

  const activity = db
    .select({
      id: auditLog.id,
      action: auditLog.action,
      entityType: auditLog.entityType,
      entityId: auditLog.entityId,
      detail: auditLog.detail,
      createdAt: auditLog.createdAt,
      userName: users.name,
    })
    .from(auditLog)
    .innerJoin(users, eq(users.id, auditLog.userId))
    .where(eq(auditLog.orgId, orgId))
    .orderBy(desc(auditLog.createdAt))
    .limit(8)
    .all();

  const ongoingNegotiations = db
    .select({ value: count() })
    .from(negotiations)
    .where(
      and(
        eq(negotiations.orgId, orgId),
        sql`${negotiations.status} in ('active','pending_approval')`,
      ),
    )
    .get();

  const pendingApprovals = db
    .select({ value: count() })
    .from(negotiations)
    .where(
      and(
        eq(negotiations.orgId, orgId),
        eq(negotiations.status, "pending_approval"),
      ),
    )
    .get();

  const awaitingPoApprovals = db
    .select({ value: count() })
    .from(purchaseOrders)
    .where(
      and(
        eq(purchaseOrders.orgId, orgId),
        eq(purchaseOrders.status, "awaiting_approval"),
      ),
    )
    .get();

  const negotiationItems = db
    .select({
      id: negotiations.id,
      status: negotiations.status,
      currentLandedUnitPaise: negotiations.currentLandedUnitPaise,
      currentLandedTotalPaise: negotiations.currentLandedTotalPaise,
      roundCount: negotiations.roundCount,
      updatedAt: negotiations.updatedAt,
      requirementId: requirements.id,
      requirementTitle: requirements.title,
      unit: requirements.unit,
      supplierName: suppliers.name,
    })
    .from(negotiations)
    .innerJoin(requirements, eq(requirements.id, negotiations.requirementId))
    .innerJoin(suppliers, eq(suppliers.id, negotiations.supplierId))
    .where(
      and(
        eq(negotiations.orgId, orgId),
        sql`${negotiations.status} in ('active','pending_approval')`,
      ),
    )
    .orderBy(desc(negotiations.updatedAt))
    .limit(5)
    .all();

  const activeOrders = db
    .select({ value: count() })
    .from(purchaseOrders)
    .where(
      and(
        eq(purchaseOrders.orgId, orgId),
        sql`${purchaseOrders.status} in ('draft','awaiting_approval','sent','acknowledged','partially_delivered')`,
      ),
    )
    .get();

  const openDiscrepancies = db
    .select({ value: count() })
    .from(reconciliations)
    .where(
      and(
        eq(reconciliations.orgId, orgId),
        eq(reconciliations.status, "discrepancy_open"),
      ),
    )
    .get();

  const deliveryQueue = getDeliveryQueue(orgId);
  const delayedOrders = deliveryQueue.delayed;
  const expectedDeliveries = deliveryQueue.expected;

  const recentOrders = db
    .select({
      id: purchaseOrders.id,
      poNumber: purchaseOrders.poNumber,
      status: purchaseOrders.status,
      totalPaise: purchaseOrders.totalPaise,
      promisedDeliveryDate: purchaseOrders.promisedDeliveryDate,
      supplierName: suppliers.name,
      reconciliationStatus: reconciliations.status,
    })
    .from(purchaseOrders)
    .innerJoin(suppliers, eq(suppliers.id, purchaseOrders.supplierId))
    .leftJoin(reconciliations, eq(reconciliations.poId, purchaseOrders.id))
    .where(eq(purchaseOrders.orgId, orgId))
    .orderBy(desc(purchaseOrders.updatedAt))
    .limit(5)
    .all();

  const supplierSpend = db.select({
    id: suppliers.id, name: suppliers.name, orders: count(),
    total: sql<number>`sum(${purchaseOrders.totalPaise})`,
  }).from(purchaseOrders)
    .innerJoin(suppliers, and(eq(suppliers.id, purchaseOrders.supplierId), eq(suppliers.orgId, orgId)))
    .where(and(eq(purchaseOrders.orgId, orgId),
      inArray(purchaseOrders.status, ["sent","acknowledged","partially_delivered","completed"])))
    .groupBy(suppliers.id, suppliers.name)
    .orderBy(desc(sql`sum(${purchaseOrders.totalPaise})`), asc(suppliers.name)).all();

  const supplierPerformance = db
    .select({
      id: suppliers.id,
      name: suppliers.name,
      measured: count(),
      onTime: sql<number>`sum(case when ${deliveries.actualDeliveryDate} <= ${purchaseOrders.promisedDeliveryDate} then 1 else 0 end)`,
      firstDelivery: sql<string>`min(${deliveries.actualDeliveryDate})`,
      lastDelivery: sql<string>`max(${deliveries.actualDeliveryDate})`,
    })
    .from(deliveries)
    .innerJoin(purchaseOrders, and(eq(purchaseOrders.id, deliveries.poId), eq(purchaseOrders.orgId, orgId)))
    .innerJoin(suppliers, and(eq(suppliers.id, purchaseOrders.supplierId), eq(suppliers.orgId, orgId)))
    .where(and(
      eq(deliveries.orgId, orgId),
      gt(deliveries.receivedQuantity, 0),
      isNotNull(purchaseOrders.promisedDeliveryDate),
    ))
    .groupBy(suppliers.id)
    .orderBy(desc(sql`max(${deliveries.actualDeliveryDate})`), asc(suppliers.name), asc(suppliers.id))
    .limit(3)
    .all();

  return {
    activeRequirements: active?.value ?? 0,
    quotesRecorded: quoteTotal?.value ?? 0,
    suppliers: supplierTotal?.value ?? 0,
    awaitingReply: awaitingReply?.value ?? 0,
    ongoingNegotiations: ongoingNegotiations?.value ?? 0,
    pendingApprovals: (pendingApprovals?.value ?? 0) + (awaitingPoApprovals?.value ?? 0),
    activeOrders: activeOrders?.value ?? 0,
    delayedOrders,
    expectedDeliveries,
    openDiscrepancies: openDiscrepancies?.value ?? 0,
    recent,
    negotiationItems,
    recentOrders,
    supplierPerformance,
    supplierSpend,
    activity,
  };
}

export function getNegotiations(orgId: string, limit?: number) {
  const query = getDb()
    .select({
      ...getTableColumns(negotiations),
      requirementStatus: requirements.status,
      deliveryBy: requirements.deliveryBy,
      validity: quotes.validity,
      quoteMoq: quotes.moq,
      quoteDeliveryDays: quotes.deliveryDays,
      supplierRound: negotiationRounds.roundNumber,
      revisedTotal: negotiationRounds.landedTotalPaise,
      revisedUnit: negotiationRounds.landedUnitPaise,
      revisedMoq: negotiationRounds.moq,
      revisedDeliveryDays: negotiationRounds.deliveryDays,
      pendingReply: sql<string | null>`(
        select m.id from inbound_messages m
        where m.org_id = ${orgId} and m.status = 'pending_review'
        and m.requirement_id = ${negotiations.requirementId}
        and m.supplier_id = ${negotiations.supplierId}
        order by m.received_at desc, m.id desc limit 1
      )`,
      requirementTitle: requirements.title,
      productName: requirements.productName,
      quantity: requirements.quantity,
      unit: requirements.unit,
      supplierName: suppliers.name,
      initialLandedUnitPaise: quotes.landedUnitPaise,
      initialLandedTotalPaise: quotes.landedTotalPaise,
    })
    .from(negotiations)
    .innerJoin(requirements, and(eq(requirements.orgId, orgId), eq(requirements.id, negotiations.requirementId)))
    .innerJoin(suppliers, and(eq(suppliers.orgId, orgId), eq(suppliers.id, negotiations.supplierId)))
    .innerJoin(quotes, and(eq(quotes.orgId, orgId), eq(quotes.id, negotiations.quoteId)))
    .leftJoin(negotiationRounds, and(
      eq(negotiationRounds.orgId, orgId),
      eq(negotiationRounds.negotiationId, negotiations.id),
      eq(negotiationRounds.roundNumber, sql`(
        select max(r.round_number) from negotiation_rounds r
        where r.org_id = ${orgId} and r.negotiation_id = ${negotiations.id}
        and r.actor = 'supplier' and r.kind = 'supplier_offer'
      )`),
    ))
    .where(eq(negotiations.orgId, orgId))
    .orderBy(desc(negotiations.updatedAt));
  return limit ? query.limit(limit).all() : query.all();
}

export function getNegotiationsForRequirement(orgId: string, requirementId: string) {
  return getDb()
    .select({
      latestKind: negotiationRounds.kind,
      ...getTableColumns(negotiations),
      supplierName: suppliers.name,
    })
    .from(negotiations)
    .leftJoin(negotiationRounds, and(
      eq(negotiationRounds.orgId, orgId),
      eq(negotiationRounds.negotiationId, negotiations.id),
      eq(negotiationRounds.roundNumber, negotiations.roundCount),
    ))
    .innerJoin(suppliers, and(eq(suppliers.orgId, orgId), eq(suppliers.id, negotiations.supplierId)))
    .where(
      and(
        eq(negotiations.orgId, orgId),
        eq(negotiations.requirementId, requirementId),
      ),
    )
    .orderBy(desc(negotiations.updatedAt))
    .all();
}

export function getPendingReply(orgId: string, id: string, supplierId: string, requirementId: string) {
  const source = getDb().select({
    id: inboundMessages.id, channel: inboundMessages.channel, sender: inboundMessages.senderAddress,
    receivedAt: inboundMessages.receivedAt, body: inboundMessages.body, requirementId: inboundMessages.requirementId,
  }).from(inboundMessages).where(and(
    eq(inboundMessages.orgId, orgId), eq(inboundMessages.id, id),
    eq(inboundMessages.supplierId, supplierId), eq(inboundMessages.status, "pending_review"),
  )).get();
  return source && (source.requirementId === null || source.requirementId === requirementId) ? source : null;
}

export function getNegotiationDetail(orgId: string, id: string) {
  const db = getDb();
  const negotiation = db
    .select()
    .from(negotiations)
    .where(and(eq(negotiations.orgId, orgId), eq(negotiations.id, id)))
    .get();
  if (!negotiation) return null;

  const requirement = getRequirement(orgId, negotiation.requirementId);
  const supplier = getSupplier(orgId, negotiation.supplierId);
  const quote = db
    .select()
    .from(quotes)
    .where(and(eq(quotes.orgId, orgId), eq(quotes.id, negotiation.quoteId)))
    .get();
  if (!requirement || !supplier || !quote) return null;

  const rounds = db
    .select()
    .from(negotiationRounds)
    .where(
      and(
        eq(negotiationRounds.orgId, orgId),
        eq(negotiationRounds.negotiationId, negotiation.id),
      ),
    )
    .orderBy(asc(negotiationRounds.roundNumber))
    .all();

  const submitter = negotiation.submittedBy
    ? db
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, negotiation.submittedBy))
        .get()
    : null;
  const approver = negotiation.approvedBy
    ? db
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, negotiation.approvedBy))
        .get()
    : null;

  return {
    negotiation,
    requirement,
    supplier,
    quote,
    rounds,
    submittedByName: submitter?.name ?? null,
    approvedByName: approver?.name ?? null,
  };
}

export function getSupplierNegotiationHistory(
  orgId: string,
  supplierId: string,
  excludeNegotiationId?: string,
) {
  const rows = getDb()
    .select({
      id: negotiations.id,
      status: negotiations.status,
      roundCount: negotiations.roundCount,
      currentLandedUnitPaise: negotiations.currentLandedUnitPaise,
      currentLandedTotalPaise: negotiations.currentLandedTotalPaise,
      currentTransportPaise: negotiations.currentTransportPaise,
      currentCreditDays: negotiations.currentCreditDays,
      currentPaymentTerms: negotiations.currentPaymentTerms,
      createdAt: negotiations.createdAt,
      updatedAt: negotiations.updatedAt,
      requirementId: requirements.id,
      requirementTitle: requirements.title,
      productName: requirements.productName,
      productKey: requirements.productKey,
      unit: requirements.unit,
      initialUnitPricePaise: quotes.unitPricePaise,
      initialLandedUnitPaise: quotes.landedUnitPaise,
      initialLandedTotalPaise: quotes.landedTotalPaise,
      initialTransportPaise: quotes.transportPaise,
      initialPaymentTerms: quotes.paymentTerms,
    })
    .from(negotiations)
    .innerJoin(requirements, and(eq(requirements.id, negotiations.requirementId), eq(requirements.orgId, orgId)))
    .innerJoin(quotes, and(eq(quotes.id, negotiations.quoteId), eq(quotes.orgId, orgId)))
    .where(
      and(
        eq(negotiations.orgId, orgId),
        eq(negotiations.supplierId, supplierId),
        excludeNegotiationId ? ne(negotiations.id, excludeNegotiationId) : undefined,
      ),
    )
    .orderBy(desc(negotiations.createdAt))
    .all();

  const pastRecords: PastSupplierNegotiation[] = rows.map((row) => ({
    id: row.id,
    productKey: row.productKey,
    status: row.status,
    initialUnitPricePaise: row.initialUnitPricePaise,
    initialLandedUnitPaise: row.initialLandedUnitPaise,
    finalLandedUnitPaise: row.currentLandedUnitPaise,
    initialTransportPaise: row.initialTransportPaise,
    finalTransportPaise: row.currentTransportPaise,
    initialCreditDays: parseCreditDays(row.initialPaymentTerms),
    finalCreditDays: row.currentCreditDays ?? parseCreditDays(row.currentPaymentTerms),
    roundCount: row.roundCount,
    createdAt: row.createdAt,
  }));

  return { rows, pastRecords };
}

export function getPurchaseOrders(orgId: string, limit?: number) {
  const query = getDb()
    .select({
      ...getTableColumns(purchaseOrders),
      supplierName: suppliers.name,
      supplierGstin: suppliers.gstin,
      requirementTitle: requirements.title,
      reconciliationStatus: reconciliations.status,
      receivedQuantity: reconciliations.receivedQuantity,
      defectiveQuantity: reconciliations.defectiveQuantity,
      invoicedQuantity: reconciliations.invoicedQuantity,
      invoicedTotalPaise: reconciliations.invoicedTotalPaise,
    })
    .from(purchaseOrders)
    .innerJoin(suppliers, eq(suppliers.id, purchaseOrders.supplierId))
    .innerJoin(requirements, eq(requirements.id, purchaseOrders.requirementId))
    .leftJoin(reconciliations, eq(reconciliations.poId, purchaseOrders.id))
    .where(eq(purchaseOrders.orgId, orgId))
    .orderBy(desc(purchaseOrders.createdAt));
  return limit ? query.limit(limit).all() : query.all();
}

export function getPurchaseOrderByNegotiation(orgId: string, negotiationId: string) {
  return getDb()
    .select({ id: purchaseOrders.id, poNumber: purchaseOrders.poNumber, status: purchaseOrders.status })
    .from(purchaseOrders)
    .where(
      and(
        eq(purchaseOrders.orgId, orgId),
        eq(purchaseOrders.negotiationId, negotiationId),
      ),
    )
    .get();
}

export function getPurchaseOrderDetail(orgId: string, id: string) {
  const db = getDb();
  const po = db
    .select()
    .from(purchaseOrders)
    .where(and(eq(purchaseOrders.orgId, orgId), eq(purchaseOrders.id, id)))
    .get();
  if (!po) return null;

  const org = getOrganization(orgId);
  const supplier = getSupplier(orgId, po.supplierId);
  const requirement = getRequirement(orgId, po.requirementId);
  if (!supplier || !requirement) return null;

  const deliveryRows = db
    .select()
    .from(deliveries)
    .where(and(eq(deliveries.orgId, orgId), eq(deliveries.poId, po.id)))
    .orderBy(asc(deliveries.createdAt))
    .all();

  const inspectionRows = db
    .select()
    .from(inspections)
    .where(and(eq(inspections.orgId, orgId), eq(inspections.poId, po.id)))
    .orderBy(asc(inspections.createdAt))
    .all();

  const invoiceRows = db
    .select()
    .from(invoices)
    .where(and(eq(invoices.orgId, orgId), eq(invoices.poId, po.id)))
    .orderBy(asc(invoices.createdAt))
    .all();

  const reconciliationRow = db
    .select()
    .from(reconciliations)
    .where(and(eq(reconciliations.orgId, orgId), eq(reconciliations.poId, po.id)))
    .get();

  const alternativeQuotesCount =
    db
      .select({ value: count() })
      .from(quotes)
      .where(
        and(
          eq(quotes.orgId, orgId),
          eq(quotes.requirementId, po.requirementId),
          ne(quotes.supplierId, po.supplierId),
        ),
      )
      .get()?.value ?? 0;

  const approver = po.approvedBy
    ? db.select({ name: users.name }).from(users).where(eq(users.id, po.approvedBy)).get()
    : null;
  const resolver = reconciliationRow?.resolvedBy
    ? db
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, reconciliationRow.resolvedBy))
        .get()
    : null;

  const original = db.select({ total: quotes.landedTotalPaise, createdAt: quotes.createdAt })
    .from(negotiations)
    .innerJoin(quotes, and(eq(quotes.orgId, orgId), eq(quotes.id, negotiations.quoteId),
      eq(quotes.requirementId, po.requirementId), eq(quotes.supplierId, po.supplierId)))
    .where(and(eq(negotiations.orgId, orgId), eq(negotiations.id, po.negotiationId)))
    .get();

  return {
    original,
    po,
    org,
    supplier,
    requirement,
    deliveries: deliveryRows,
    inspections: inspectionRows,
    invoices: invoiceRows,
    reconciliationRow,
    alternativeQuotesCount,
    approvedByName: approver?.name ?? null,
    resolvedByName: resolver?.name ?? null,
  };
}

export function getSupplierPurchaseOrders(orgId: string, supplierId: string) {
  return getDb()
    .select({
      ...getTableColumns(purchaseOrders),
      requirementTitle: requirements.title,
      reconciliationStatus: reconciliations.status,
    })
    .from(purchaseOrders)
    .innerJoin(requirements, eq(requirements.id, purchaseOrders.requirementId))
    .leftJoin(reconciliations, eq(reconciliations.poId, purchaseOrders.id))
    .where(and(eq(purchaseOrders.orgId, orgId), eq(purchaseOrders.supplierId, supplierId)))
    .orderBy(desc(purchaseOrders.createdAt))
    .all();
}

export function getSupplierVerifiedMetrics(orgId: string, supplierId: string) {
  const db = getDb();
  const deliveryRows = db
    .select({
      receivedQuantity: deliveries.receivedQuantity,
      actualDeliveryDate: deliveries.actualDeliveryDate,
      promisedDeliveryDate: purchaseOrders.promisedDeliveryDate,
      delayReported: deliveries.delayReported,
    })
    .from(deliveries)
    .innerJoin(purchaseOrders, eq(purchaseOrders.id, deliveries.poId))
    .where(and(eq(deliveries.orgId, orgId), eq(purchaseOrders.supplierId, supplierId)))
    .all();

  const inspectionRows = db
    .select({
      inspectedQuantity: inspections.inspectedQuantity,
      acceptedQuantity: inspections.acceptedQuantity,
      defectiveQuantity: inspections.defectiveQuantity,
    })
    .from(inspections)
    .innerJoin(purchaseOrders, eq(purchaseOrders.id, inspections.poId))
    .where(and(eq(inspections.orgId, orgId), eq(purchaseOrders.supplierId, supplierId)))
    .all();

  const completed = db
    .select({ value: count() })
    .from(purchaseOrders)
    .where(
      and(
        eq(purchaseOrders.orgId, orgId),
        eq(purchaseOrders.supplierId, supplierId),
        eq(purchaseOrders.status, "completed"),
      ),
    )
    .get();

  return computeVerifiedSupplierMetrics({
    deliveries: deliveryRows,
    inspections: inspectionRows,
    completedOrderCount: completed?.value ?? 0,
  });
}

export function getAuditLog(orgId: string, limit = 100) {
  return getDb()
    .select({
      id: auditLog.id,
      action: auditLog.action,
      entityType: auditLog.entityType,
      entityId: auditLog.entityId,
      detail: auditLog.detail,
      createdAt: auditLog.createdAt,
      userName: users.name,
    })
    .from(auditLog)
    .innerJoin(users, eq(users.id, auditLog.userId))
    .where(eq(auditLog.orgId, orgId))
    .orderBy(desc(auditLog.createdAt))
    .limit(limit)
    .all();
}

export function getUnreadNotificationCount(orgId: string, role: Role = "buyer"): number {
  const db = getDb();
  const baseCond = and(eq(notifications.orgId, orgId), isNull(notifications.readAt));
  const cond =
    role === "owner" ? baseCond : and(baseCond, eq(notifications.recipientRole, "all"));
  const row = db
    .select({ value: count() })
    .from(notifications)
    .where(cond)
    .get();
  return row?.value ?? 0;
}

export function getInboxData(orgId: string, role: Role = "buyer", reply?: string) {
  const db = getDb();
  const notifCond =
    role === "owner"
      ? eq(notifications.orgId, orgId)
      : and(eq(notifications.orgId, orgId), eq(notifications.recipientRole, "all"));

  const notificationRows = db
    .select()
    .from(notifications)
    .where(notifCond)
    .orderBy(
      asc(sql`case when ${notifications.readAt} is null then 0 else 1 end`),
      desc(notifications.createdAt),
    )
    .limit(50)
    .all();

  const inboundRows = db
    .select({
      ...getTableColumns(inboundMessages),
      linkedNegotiationId: negotiationRounds.negotiationId,
      linkedRound: negotiationRounds.roundNumber,
      supplierName: suppliers.name,
      documentFileName: documentUploads.fileName,
      documentStatus: documentUploads.status,
      documentProvider: documentUploads.provider,
      documentExtractedText: documentUploads.extractedText,
      documentWarningText: documentUploads.warningText,
    })
    .from(inboundMessages)
    .leftJoin(suppliers, and(eq(suppliers.orgId, orgId), eq(suppliers.id, inboundMessages.supplierId)))
    .leftJoin(negotiationRounds, and(eq(negotiationRounds.orgId, orgId), eq(negotiationRounds.inboundId, inboundMessages.id)))
    .leftJoin(documentUploads, and(eq(documentUploads.orgId, orgId), eq(documentUploads.id, inboundMessages.documentId)))
    .where(and(eq(inboundMessages.orgId, orgId), reply ? eq(inboundMessages.id, reply) : undefined))
    .orderBy(
      asc(sql`case when ${inboundMessages.status} = 'pending_review' then 0 else 1 end`),
      desc(inboundMessages.receivedAt),
    )
    .limit(40)
    .all();

  const outboundRows = db
    .select({
      ...getTableColumns(outboundMessages),
      supplierName: suppliers.name,
    })
    .from(outboundMessages)
    .leftJoin(suppliers, eq(suppliers.id, outboundMessages.supplierId))
    .where(eq(outboundMessages.orgId, orgId))
    .orderBy(desc(outboundMessages.createdAt))
    .limit(40)
    .all();

  const documentRows = db
    .select({
      ...getTableColumns(documentUploads),
      supplierName: suppliers.name,
    })
    .from(documentUploads)
    .leftJoin(suppliers, eq(suppliers.id, documentUploads.supplierId))
    .where(eq(documentUploads.orgId, orgId))
    .orderBy(desc(documentUploads.createdAt))
    .limit(30)
    .all();

  const openRequirements = db
    .select({
      id: requirements.id,
      productName: requirements.productName,
      quantity: requirements.quantity,
      unit: requirements.unit,
      status: requirements.status,
    })
    .from(requirements)
    .where(and(eq(requirements.orgId, orgId), notInArray(requirements.status, ["closed", "cancelled"])))
    .orderBy(desc(requirements.createdAt))
    .all();

  const supplierList = db
    .select({
      id: suppliers.id,
      name: suppliers.name,
    })
    .from(suppliers)
    .where(eq(suppliers.orgId, orgId))
    .orderBy(asc(suppliers.name))
    .all();

  return {
    notifications: notificationRows,
    inboundMessages: inboundRows,
    outboundMessages: outboundRows,
    documents: documentRows,
    openRequirements,
    suppliers: supplierList,
  };
}

export function getOrganizationIntegrations(orgId: string) {
  return getDb()
    .select({
      inboundWebhookToken: organizations.inboundWebhookToken,
      whatsappPhoneId: organizations.whatsappPhoneId,
      inboundEmail: organizations.inboundEmail,
    })
    .from(organizations)
    .where(eq(organizations.id, orgId))
    .get();
}

export function getTeamMembers(orgId: string) {
  return getDb()
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      disabledAt: users.disabledAt,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.orgId, orgId))
    .orderBy(asc(users.createdAt))
    .all();
}

export function getPendingInvitations(orgId: string) {
  const now = new Date().toISOString();
  return getDb()
    .select({
      id: invitations.id,
      email: invitations.email,
      role: invitations.role,
      expiresAt: invitations.expiresAt,
      createdAt: invitations.createdAt,
      invitedByName: users.name,
    })
    .from(invitations)
    .innerJoin(users, eq(users.id, invitations.invitedBy))
    .where(
      and(
        eq(invitations.orgId, orgId),
        isNull(invitations.acceptedAt),
        isNull(invitations.revokedAt),
        gt(invitations.expiresAt, now),
      ),
    )
    .orderBy(desc(invitations.createdAt))
    .all();
}

export function getInvitationByTokenHash(tokenHash: string) {
  return getDb()
    .select({
      id: invitations.id,
      orgId: invitations.orgId,
      orgName: organizations.name,
      email: invitations.email,
      role: invitations.role,
      expiresAt: invitations.expiresAt,
      acceptedAt: invitations.acceptedAt,
      revokedAt: invitations.revokedAt,
    })
    .from(invitations)
    .innerJoin(organizations, eq(organizations.id, invitations.orgId))
    .where(eq(invitations.tokenHash, tokenHash))
    .get();
}

export function getActiveSessionCount(userId: string): number {
  const now = new Date().toISOString();
  const row = getDb()
    .select({ value: count() })
    .from(sessions)
    .where(and(eq(sessions.userId, userId), gt(sessions.expiresAt, now)))
    .get();
  return row?.value ?? 0;
}

export function getSsoConfig(orgId: string) {
  return getDb()
    .select({
      ssoDomain: organizations.ssoDomain,
      ssoProvider: organizations.ssoProvider,
      ssoIssuerUrl: organizations.ssoIssuerUrl,
      ssoEnabled: organizations.ssoEnabled,
    })
    .from(organizations)
    .where(eq(organizations.id, orgId))
    .get();
}

export function getSystemEvents(orgId: string, limit = 40) {
  return getDb()
    .select()
    .from(systemEvents)
    .where(eq(systemEvents.orgId, orgId))
    .orderBy(desc(systemEvents.createdAt))
    .limit(limit)
    .all();
}

export function getOriginalDocument(orgId: string, id: string) {
  return getDb()
    .select({
      fileName: documentUploads.fileName,
      mimeType: documentUploads.mimeType,
      storagePath: documentUploads.storagePath,
      byteSize: documentUploads.byteSize,
    })
    .from(documentUploads)
    .where(and(eq(documentUploads.orgId, orgId), eq(documentUploads.id, id)))
    .get();
}

export function recentPriceImports(orgId: string) {
  return getDb().select().from(priceHistory).where(eq(priceHistory.orgId, orgId))
    .orderBy(desc(priceHistory.createdAt), desc(priceHistory.date)).limit(50).all();
}

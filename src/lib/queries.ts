import { and, asc, count, desc, eq, ne, sql } from "drizzle-orm";
import { getTableColumns } from "drizzle-orm";
import { getDb } from "./db";
import {
  auditLog,
  negotiationRounds,
  negotiations,
  outreach,
  organizations,
  quotes,
  requirements,
  suppliers,
  users,
} from "./db/schema";
import { parseCreditDays, type PastSupplierNegotiation } from "./negotiation";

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
    .innerJoin(suppliers, eq(suppliers.id, quotes.supplierId))
    .where(and(eq(quotes.orgId, orgId), eq(quotes.requirementId, requirementId)))
    .orderBy(quotes.landedUnitPaise)
    .all();
}

export function getBenchmarkObservations(orgId: string, productKey: string) {
  return getDb()
    .select({ unitPaise: quotes.landedUnitPaise, date: quotes.createdAt })
    .from(quotes)
    .innerJoin(requirements, eq(requirements.id, quotes.requirementId))
    .where(
      and(
        eq(quotes.orgId, orgId),
        eq(requirements.productKey, productKey),
        ne(requirements.status, "cancelled"),
      ),
    )
    .all();
}

export function getSuppliers(orgId: string) {
  return getDb()
    .select()
    .from(suppliers)
    .where(eq(suppliers.orgId, orgId))
    .orderBy(suppliers.name)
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
      productName: requirements.productName,
    })
    .from(quotes)
    .innerJoin(requirements, eq(requirements.id, quotes.requirementId))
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
    .innerJoin(suppliers, eq(suppliers.id, outreach.supplierId))
    .where(and(eq(outreach.orgId, orgId), eq(outreach.requirementId, requirementId)))
    .orderBy(desc(outreach.createdAt))
    .all();
}

export function getOutreachThread(orgId: string, requirementId: string, supplierId: string) {
  return getDb()
    .select()
    .from(outreach)
    .where(
      and(
        eq(outreach.orgId, orgId),
        eq(outreach.requirementId, requirementId),
        eq(outreach.supplierId, supplierId),
      ),
    )
    .get();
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
    .where(and(eq(outreach.orgId, orgId), eq(outreach.status, "sent")))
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

  return {
    activeRequirements: active?.value ?? 0,
    quotesRecorded: quoteTotal?.value ?? 0,
    suppliers: supplierTotal?.value ?? 0,
    awaitingReply: awaitingReply?.value ?? 0,
    ongoingNegotiations: ongoingNegotiations?.value ?? 0,
    pendingApprovals: pendingApprovals?.value ?? 0,
    recent,
    negotiationItems,
    activity,
  };
}

export function getNegotiations(orgId: string, limit?: number) {
  const query = getDb()
    .select({
      ...getTableColumns(negotiations),
      requirementTitle: requirements.title,
      productName: requirements.productName,
      quantity: requirements.quantity,
      unit: requirements.unit,
      supplierName: suppliers.name,
      initialLandedUnitPaise: quotes.landedUnitPaise,
      initialLandedTotalPaise: quotes.landedTotalPaise,
    })
    .from(negotiations)
    .innerJoin(requirements, eq(requirements.id, negotiations.requirementId))
    .innerJoin(suppliers, eq(suppliers.id, negotiations.supplierId))
    .innerJoin(quotes, eq(quotes.id, negotiations.quoteId))
    .where(eq(negotiations.orgId, orgId))
    .orderBy(desc(negotiations.updatedAt));
  return limit ? query.limit(limit).all() : query.all();
}

export function getNegotiationsForRequirement(orgId: string, requirementId: string) {
  return getDb()
    .select({
      ...getTableColumns(negotiations),
      supplierName: suppliers.name,
    })
    .from(negotiations)
    .innerJoin(suppliers, eq(suppliers.id, negotiations.supplierId))
    .where(
      and(
        eq(negotiations.orgId, orgId),
        eq(negotiations.requirementId, requirementId),
      ),
    )
    .orderBy(desc(negotiations.updatedAt))
    .all();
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
    .innerJoin(requirements, eq(requirements.id, negotiations.requirementId))
    .innerJoin(quotes, eq(quotes.id, negotiations.quoteId))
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

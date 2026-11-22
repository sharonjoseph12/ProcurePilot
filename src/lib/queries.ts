import { and, count, desc, eq, ne, sql } from "drizzle-orm";
import { getTableColumns } from "drizzle-orm";
import { getDb } from "./db";
import {
  auditLog,
  outreach,
  organizations,
  quotes,
  requirements,
  suppliers,
  users,
} from "./db/schema";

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

  return {
    activeRequirements: active?.value ?? 0,
    quotesRecorded: quoteTotal?.value ?? 0,
    suppliers: supplierTotal?.value ?? 0,
    awaitingReply: awaitingReply?.value ?? 0,
    recent,
    activity,
  };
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

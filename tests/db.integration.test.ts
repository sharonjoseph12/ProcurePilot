import { and, inArray } from "drizzle-orm";
import { buyingDecision, buyingQueue, deliveryRisk } from "@/lib/buying-queue";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createDb } from "@/lib/db";
import { computeLandedCost } from "@/lib/money";

describe("database bootstrap", () => {
  it("applies migrations to a fresh database", () => {
    const { sqlite } = createDb(":memory:");
    const tables = sqlite
      .prepare("select name from sqlite_master where type = 'table' order by name")
      .all() as Array<{ name: string }>;
    const names = tables.map((table) => table.name);
    expect(names).toContain("organizations");
    expect(names).toContain("requirements");
    expect(names).toContain("quotes");
    expect(names).toContain("negotiations");
    expect(names).toContain("negotiation_rounds");
    expect(names).toContain("purchase_orders");
    expect(names).toContain("deliveries");
    expect(names).toContain("inspections");
    expect(names).toContain("invoices");
    expect(names).toContain("reconciliations");
    expect(names).toContain("document_uploads");
    expect(names).toContain("inbound_messages");
    expect(names).toContain("outbound_messages");
    expect(names).toContain("notifications");
    expect(names).toContain("invitations");
    expect(names).toContain("rate_limits");
    expect(names).toContain("system_events");
    expect(names).toContain("audit_log");
    sqlite.close();
  });
});

process.env.DATABASE_PATH = ":memory:";
const { getDb } = await import("@/lib/db");
const schema = await import("@/lib/db/schema");
const queries = await import("@/lib/queries");

describe("tenant-scoped queries", () => {
  const now = new Date().toISOString();
  const orgA = randomUUID();
  const orgB = randomUUID();
  const userA = randomUUID();
  const userB = randomUUID();
  const supplierA = randomUUID();
  const supplierB = randomUUID();
  const requirementA = randomUUID();
  const requirementB = randomUUID();
  const quoteA = randomUUID();

  const db = getDb();
  db.insert(schema.organizations)
    .values([
      { id: orgA, name: "Alpha Textiles", createdAt: now },
      { id: orgB, name: "Beta Foods", createdAt: now },
    ])
    .run();
  db.insert(schema.users)
    .values([
      {
        id: userA,
        orgId: orgA,
        name: "Asha",
        email: "asha@alpha.test",
        passwordHash: "x",
        role: "owner",
        createdAt: now,
      },
      {
        id: userB,
        orgId: orgB,
        name: "Bilal",
        email: "bilal@beta.test",
        passwordHash: "x",
        role: "owner",
        createdAt: now,
      },
    ])
    .run();
  db.insert(schema.suppliers)
    .values([
      { id: supplierA, orgId: orgA, name: "Pune Fabrics", createdAt: now, updatedAt: now },
      { id: supplierB, orgId: orgB, name: "Nashik Grains", createdAt: now, updatedAt: now },
    ])
    .run();
  db.insert(schema.requirements)
    .values([
      {
        id: requirementA,
        orgId: orgA,
        createdBy: userA,
        title: "Cotton T-shirts",
        productName: "Cotton T-Shirts",
        productKey: "cotton t shirt",
        quantity: 2000,
        unit: "pcs",
        status: "quoted",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: requirementB,
        orgId: orgB,
        createdBy: userB,
        title: "Rice",
        productName: "Rice",
        productKey: "rice",
        quantity: 500,
        unit: "kg",
        status: "sourcing",
        createdAt: now,
        updatedAt: now,
      },
    ])
    .run();

  const landed = computeLandedCost({
    unitPricePaise: 28_000,
    quantity: 2000,
    gstRateBp: 500,
    gstIncluded: false,
    transportPaise: 30_000,
    packagingPaise: 0,
    otherPaise: 0,
  });

  db.insert(schema.quotes)
    .values({
      id: quoteA,
      orgId: orgA,
      requirementId: requirementA,
      supplierId: supplierA,
      unitPricePaise: 28_000,
      gstRateBp: 500,
      gstIncluded: false,
      transportPaise: 30_000,
      packagingPaise: 0,
      otherPaise: 0,
      gstPaise: landed.gstPaise,
      landedTotalPaise: landed.landedTotalPaise,
      landedUnitPaise: landed.landedUnitPaise,
      createdBy: userA,
      createdAt: now,
    })
    .run();

  it("returns only the organization's requirements", () => {
    expect(queries.getRequirements(orgA)).toHaveLength(1);
    expect(queries.getRequirements(orgB)).toHaveLength(1);
    expect(queries.getRequirements(orgA)[0]?.id).toBe(requirementA);
    expect(queries.getRequirements(orgB)[0]?.id).toBe(requirementB);
  });

  it("does not expose another organization's quote or supplier", () => {
    expect(queries.getQuotesForRequirement(orgB, requirementA)).toHaveLength(0);
    expect(queries.getSupplier(orgB, supplierA)).toBeUndefined();
    expect(queries.getRequirement(orgB, requirementA)).toBeUndefined();
  });

  it("scopes benchmarks and dashboard counts by organization", () => {
    expect(queries.getBenchmarkObservations(orgA, "cotton t shirt")).toHaveLength(1);
    expect(queries.getBenchmarkObservations(orgB, "cotton t shirt")).toHaveLength(0);
    expect(queries.getDashboard(orgA).activeRequirements).toBe(1);
    expect(queries.getDashboard(orgB).quotesRecorded).toBe(0);
  });

  it("persists the exact landed cost", () => {
    const rows = queries.getQuotesForRequirement(orgA, requirementA);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.landedTotalPaise).toBe(58_830_000);
    expect(rows[0]?.landedUnitPaise).toBe(29_415);
    expect(queries.getSupplierMetrics(orgA, supplierA).quoteCount).toBe(1);
  });

  it("isolates negotiations and enforces one negotiation per quote", () => {
    const negId = randomUUID();
    db.insert(schema.negotiations)
      .values({
        id: negId,
        orgId: orgA,
        requirementId: requirementA,
        quoteId: quoteA,
        supplierId: supplierA,
        targetUnitPaise: 28_000,
        maxUnitPaise: 29_500,
        openingUnitPaise: 26_500,
        currentUnitPricePaise: 28_000,
        currentGstRateBp: 500,
        currentGstIncluded: false,
        currentTransportPaise: 30_000,
        currentGstPaise: landed.gstPaise,
        currentLandedTotalPaise: landed.landedTotalPaise,
        currentLandedUnitPaise: landed.landedUnitPaise,
        createdBy: userA,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    expect(queries.getNegotiations(orgA)).toHaveLength(1);
    expect(queries.getNegotiations(orgB)).toHaveLength(0);
    expect(queries.getNegotiationDetail(orgB, negId)).toBeNull();
    expect(() =>
      db
        .insert(schema.negotiations)
        .values({
          id: randomUUID(),
          orgId: orgA,
          requirementId: requirementA,
          quoteId: quoteA,
          supplierId: supplierA,
          targetUnitPaise: 28_000,
          openingUnitPaise: 26_500,
          currentUnitPricePaise: 28_000,
          currentGstPaise: landed.gstPaise,
          currentLandedTotalPaise: landed.landedTotalPaise,
          currentLandedUnitPaise: landed.landedUnitPaise,
          createdBy: userA,
          createdAt: now,
          updatedAt: now,
        })
        .run(),
    ).toThrow();
  });

  it("prioritizes expiring offers and distinguishes proposals from supplier prices", () => {
    const today = "2026-12-15";
    const item = { ...queries.getNegotiations(orgA)[0]!, validity: null, deliveryBy: null };
    const proposal = { ...item, roundCount: 1, currentLandedTotalPaise: 1 };
    expect(buyingDecision(proposal, today)).toMatchObject({ action: "Check response", total: 58_830_000 });
    expect(buyingDecision({ ...item, validity: "2026-12-14" }, today).action).toBe("Renew quote");
    const urgent = { ...item, validity: "2026-12-17" };
    const lastDay = { ...item, deliveryBy: "2026-12-20", quoteDeliveryDays: 5 };
    expect(buyingDecision(lastDay, today)).toMatchObject({ urgent: true, orderBy: today });
    const rows = buyingQueue([item, proposal, urgent, { ...urgent, status: "agreed" }], today);
    expect(rows[0]!.item).toBe(urgent);
    expect(rows.at(-1)?.closed).toBe(true);
    expect(buyingDecision({ ...item, supplierRound: 1, roundCount: 1, revisedTotal: 56_000_001 }, today).gap).toBe(1);
  });

  it("checks estimated arrival against the calendar deadline including year rollover", () => {
    expect(deliveryRisk("2026-12-31", "2027-01-02", 2)).toBeNull();
    expect(deliveryRisk("2026-12-31", "2027-01-02", 3)).toContain("after");
    expect(deliveryRisk("2026-12-31", "2027-01-02", null)).toContain("Confirm");
  });

  it("only links pending messages matched to the supplier, requirement and workspace", ({ onTestFinished }) => {
    onTestFinished(() => {
      db.delete(schema.inboundMessages).where(and(
        inArray(schema.inboundMessages.orgId, [orgA, orgB]),
        inArray(schema.inboundMessages.id, ["other-org", "no-supplier", "no-request", "dismissed", "match"]),
      )).run();
    });
    const message = { orgId: orgA, requirementId: requirementA, supplierId: supplierA,
      channel: "email" as const, senderAddress: "test@example.invalid", receivedAt: now };
    db.insert(schema.inboundMessages).values([
      { ...message, id: "other-org", externalMessageId: "one", orgId: orgB },
      { ...message, id: "no-supplier", externalMessageId: "two", supplierId: null },
      { ...message, id: "no-request", externalMessageId: "three", requirementId: null },
      { ...message, id: "dismissed", externalMessageId: "four", status: "dismissed" },
    ]).run();
    expect(queries.getNegotiations(orgA)[0]!.pendingReply).toBeNull();
    db.insert(schema.inboundMessages).values({ ...message, id: "match", externalMessageId: "five" }).run();
    const row = queries.getNegotiations(orgA)[0]!;
    expect(buyingDecision(row, "2026-12-15").href).toBe("/app/inbox?view=messages&reply=match");
  });

  it("isolates purchase orders and enforces unique supplier invoice numbers", () => {
    const neg = db
      .select()
      .from(schema.negotiations)
      .all()[0]!;
    const poId = randomUUID();
    db.insert(schema.purchaseOrders)
      .values({
        id: poId,
        orgId: orgA,
        negotiationId: neg.id,
        requirementId: requirementA,
        supplierId: supplierA,
        poNumber: "PO-2026-0001",
        status: "sent",
        productName: "Cotton T-Shirts",
        productKey: "cotton t shirt",
        quantity: 2000,
        unit: "pcs",
        unitPricePaise: 28_000,
        gstRateBp: 500,
        gstIncluded: false,
        transportPaise: 30_000,
        gstPaise: landed.gstPaise,
        totalPaise: landed.landedTotalPaise,
        landedUnitPaise: landed.landedUnitPaise,
        createdBy: userA,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    expect(queries.getPurchaseOrders(orgA)).toHaveLength(1);
    expect(queries.getPurchaseOrders(orgB)).toHaveLength(0);
    expect(queries.getPurchaseOrderDetail(orgB, poId)).toBeNull();

    db.insert(schema.invoices)
      .values({
        id: randomUUID(),
        orgId: orgA,
        poId,
        supplierId: supplierA,
        invoiceNumber: "INV-001",
        invoiceDate: "2026-12-05",
        invoicedQuantity: 2000,
        invoicedUnitPaise: 28_000,
        invoicedTaxPaise: landed.gstPaise,
        invoicedExtrasPaise: 30_000,
        invoicedTotalPaise: landed.landedTotalPaise,
        createdBy: userA,
        createdAt: now,
      })
      .run();

    expect(() =>
      db
        .insert(schema.invoices)
        .values({
          id: randomUUID(),
          orgId: orgA,
          poId,
          supplierId: supplierA,
          invoiceNumber: "INV-001",
          invoiceDate: "2026-12-06",
          invoicedQuantity: 2000,
          invoicedUnitPaise: 28_000,
          invoicedTaxPaise: 0,
          invoicedExtrasPaise: 0,
          invoicedTotalPaise: 56_000_000,
          createdBy: userA,
          createdAt: now,
        })
        .run(),
    ).toThrow();
  });

  it("isolates notifications, inbound messages, and documents per tenant", () => {
    db.insert(schema.documentUploads)
      .values({
        id: randomUUID(),
        orgId: orgA,
        kind: "quote",
        fileName: "alpha-quote.pdf",
        mimeType: "application/pdf",
        byteSize: 512,
        sha256: "abc123",
        storagePath: "/tmp/alpha-quote.pdf",
        status: "extracted",
        provider: "deterministic_pdf",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const msgId = randomUUID();
    db.insert(schema.inboundMessages)
      .values({
        id: msgId,
        orgId: orgA,
        channel: "email",
        externalMessageId: "ext-101",
        senderAddress: "sales@supplier.test",
        subject: "Quotation",
        body: "Rs 150 per pc",
        receivedAt: now,
      })
      .run();

    // Duplicate externalMessageId in same org + channel violates unique index
    expect(() =>
      db
        .insert(schema.inboundMessages)
        .values({
          id: randomUUID(),
          orgId: orgA,
          channel: "email",
          externalMessageId: "ext-101",
          senderAddress: "sales@supplier.test",
          subject: "Quotation",
          body: "Duplicate",
          receivedAt: now,
        })
        .run(),
    ).toThrow();

    db.insert(schema.notifications)
      .values([
        {
          id: randomUUID(),
          orgId: orgA,
          recipientRole: "all",
          kind: "inbound_message",
          title: "Alpha alert",
          body: "Inbound quote",
          linkUrl: "/app/inbox",
          entityType: "inbound_message",
          entityId: msgId,
          dedupeKey: "inbound:email:ext-101",
          createdAt: now,
        },
        {
          id: randomUUID(),
          orgId: orgA,
          recipientRole: "owner",
          kind: "approval_needed",
          title: "Owner approval",
          body: "Above ceiling",
          linkUrl: "/app/inbox",
          entityType: "negotiation",
          entityId: randomUUID(),
          dedupeKey: "approval:1",
          createdAt: now,
        },
      ])
      .run();

    expect(queries.getUnreadNotificationCount(orgA, "owner")).toBe(2);
    expect(queries.getUnreadNotificationCount(orgA, "buyer")).toBe(1);
    expect(queries.getUnreadNotificationCount(orgB, "owner")).toBe(0);

    const inboxB = queries.getInboxData(orgB, "owner");
    expect(inboxB.inboundMessages).toHaveLength(0);
    expect(inboxB.documents).toHaveLength(0);
    expect(inboxB.notifications).toHaveLength(0);
  });
});

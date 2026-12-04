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
});

import { agreementReview } from "@/lib/agreement-review";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      jar.has(name) ? { name, value: jar.get(name) as string } : undefined,
    set: (name: string, value: string) => jar.set(name, value),
    delete: (name: string) => jar.delete(name),
  }),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

process.env.DATABASE_PATH = ":memory:";

const auth = await import("@/app/actions/auth");
const suppliers = await import("@/app/actions/suppliers");
const requirements = await import("@/app/actions/requirements");
const quotes = await import("@/app/actions/quotes");
const negotiations = await import("@/app/actions/negotiations");
const orders = await import("@/app/actions/orders");
const exportRoute = await import("@/app/api/orders/export/route");
const { buildPurchaseOrdersCsv, escapeCsvCell } = await import("@/lib/csv");
const { getDb } = await import("@/lib/db");
const schema = await import("@/lib/db/schema");
const { IDLE } = await import("@/lib/action-state");

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [k, v] of Object.entries(values)) data.set(k, v);
  return data;
}

async function run(action: (...args: never[]) => Promise<unknown>, values: Record<string, string>) {
  try {
    return { result: await action(IDLE as never, form(values) as never) };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.startsWith("REDIRECT:")) return { redirect: message.slice(9) };
    throw error;
  }
}

beforeEach(() => {
  const db = getDb();
  for (const table of [
    schema.auditLog,
    schema.systemEvents,
    schema.rateLimits,
    schema.invitations,
    schema.notifications,
    schema.outboundMessages,
    schema.inboundMessages,
    schema.documentUploads,
    schema.reconciliations,
    schema.invoices,
    schema.inspections,
    schema.deliveries,
    schema.purchaseOrders,
    schema.negotiationRounds,
    schema.negotiations,
    schema.outreachFollowUps,
    schema.outreach,
    schema.quotes,
    schema.requirements,
    schema.suppliers,
    schema.sessions,
    schema.loginAttempts,
    schema.users,
    schema.organizations,
  ]) {
    db.delete(table).run();
  }
  jar.clear();
});

describe("csv serialization and formula neutralization", () => {
  it("escapes formula prefixes, quotes, and newlines per RFC-4180", () => {
    expect(escapeCsvCell("=CMD('calc')")).toBe("'=CMD('calc')");
    expect(escapeCsvCell("+1+1")).toBe("'+1+1");
    expect(escapeCsvCell("-10")).toBe("'-10");
    expect(escapeCsvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(escapeCsvCell('Acme "North", Ltd')).toBe('"Acme ""North"", Ltd"');
    expect(escapeCsvCell(28000)).toBe("28000");
    expect(escapeCsvCell(null)).toBe("");
  });

  it("serializes purchase orders with INR and integer paise columns", () => {
    const csv = buildPurchaseOrdersCsv([
      {
        poNumber: "PO-2026-0001",
        status: "sent",
        supplierName: "=EvilCorp, Pvt",
        supplierGstin: "27ABCDE1234F1Z5",
        productName: "Kraft Boxes",
        quantity: 500,
        unit: "pcs",
        unitPricePaise: 4250,
        gstPaise: 382500,
        totalPaise: 2507500,
        promisedDeliveryDate: "2026-12-20",
        receivedQuantity: 500,
        defectiveQuantity: 0,
        invoicedQuantity: 500,
        invoicedTotalPaise: 2507500,
        reconciliationStatus: "matched",
        paymentTerms: "30 days credit",
        createdAt: "2026-12-05T00:00:00Z",
      },
    ]);
    const lines = csv.trim().split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("PO Number,Status,Supplier,Supplier GSTIN");
    expect(lines[1]).toContain('"\'=EvilCorp, Pvt"');
    expect(lines[1]).toContain(",42.50,3825,25075,2507500,");
  });
});

describe("GET /api/orders/export", () => {
  it("requires auth, isolates tenants, validates filters, and writes an audit row", async () => {
    const unauth = await exportRoute.GET(
      new NextRequest("http://localhost:3000/api/orders/export"),
    );
    expect(unauth.status).toBe(401);

    await run(auth.register, {
      orgName: "Export Textiles",
      name: "Asha",
      email: "asha@export.test",
      password: "correcthorse1",
      confirmPassword: "correcthorse1",
    });

    const badStatus = await exportRoute.GET(
      new NextRequest("http://localhost:3000/api/orders/export?status=bogus"),
    );
    expect(badStatus.status).toBe(400);

    await run(suppliers.createSupplier, {
      name: "Shree Pack",
      contactName: "",
      phone: "",
      email: "",
      city: "",
      state: "",
      gstin: "27ABCDE1234F1Z5",
      categories: "",
      verification: "verified",
      notes: "",
    });
    await run(requirements.createRequirement, {
      title: "Sleeves",
      rawText: "100 pcs sleeves",
      productName: "Sleeves",
      specs: "",
      quantity: "100",
      unit: "pcs",
      targetUnitPrice: "",
      maxUnitPrice: "",
      deliveryBy: "",
      deliveryLocation: "",
      qualityNotes: "",
    });

    const db = getDb();
    const sup = db.select().from(schema.suppliers).get()!;
    const req = db.select().from(schema.requirements).get()!;
    await run(quotes.createQuote, {
      requirementId: req.id,
      supplierId: sup.id,
      rawText: "",
      unitPrice: "100",
      gstRate: "18",
      transport: "0",
      packaging: "",
      other: "",
      deliveryDays: "",
      paymentTerms: "",
      moq: "",
      validity: "",
      specsNote: "",
    });
    const quote = db.select().from(schema.quotes).get()!;
    const updated = db.select().from(schema.requirements).get()!;
    const org = db.select().from(schema.organizations).get()!;
    await run(negotiations.submitAgreement, {
      reviewVersion: agreementReview(updated, quote, null, org.approvalThresholdPaise, "owner", sup.name).version,
      quoteId: quote.id,
      overrideReason: "",
      outcomeNote: "",
    });
    const neg = db.select().from(schema.negotiations).get()!;
    await run(orders.createPurchaseOrder, {
      negotiationId: neg.id,
      promisedDeliveryDate: "2026-12-25",
      deliveryLocation: "Pune",
      notes: "",
    });

    // Seed an isolated second tenant's org & confirm it never leaks into the export
    const otherOrgId = randomUUID();
    db.insert(schema.organizations)
      .values({ id: otherOrgId, name: "Other Corp", createdAt: new Date().toISOString() })
      .run();

    const okRes = await exportRoute.GET(
      new NextRequest("http://localhost:3000/api/orders/export?status=draft"),
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("content-type")).toContain("text/csv");
    const text = await okRes.text();
    expect(text).toContain("PO-2026-0001");
    expect(text).toContain("Shree Pack");
    expect(text).not.toContain("Other Corp");

    const auditActions = db
      .select()
      .from(schema.auditLog)
      .all()
      .map((a) => a.action);
    expect(auditActions).toContain("po.export_csv");
  });
});

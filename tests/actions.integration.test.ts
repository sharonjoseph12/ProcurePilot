import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { todayIST } from "@/lib/format";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Drives the real server actions against an in-memory database.
 * Next's request-scoped APIs are replaced with a cookie jar and a redirect
 * sentinel so the action bodies run unmodified.
 */

const jar = new Map<string, string>();
const requestHeaders = new Map<string, string>();

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      jar.has(name) ? { name, value: jar.get(name) as string } : undefined,
    set: (name: string, value: string) => jar.set(name, value),
    delete: (name: string) => jar.delete(name),
  }),
  headers: async () => ({
    get: (name: string) => requestHeaders.get(name.toLowerCase()) ?? null,
  }),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

process.env.DATABASE_PATH = ":memory:";
process.env.UPLOAD_DIR = "/tmp/procurepilot-test-uploads";

const auth = await import("@/app/actions/auth");
const requirements = await import("@/app/actions/requirements");
const suppliers = await import("@/app/actions/suppliers");
const quotes = await import("@/app/actions/quotes");
const outreach = await import("@/app/actions/outreach");
const negotiations = await import("@/app/actions/negotiations");
const orders = await import("@/app/actions/orders");
const integrations = await import("@/app/actions/integrations");
const settings = await import("@/app/actions/settings");
const webhook = await import("@/app/api/webhooks/inbound/route");
const { getDb } = await import("@/lib/db");
const schema = await import("@/lib/db/schema");
const queries = await import("@/lib/queries");
const { IDLE } = await import("@/lib/action-state");

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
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

const OWNER = {
  orgName: "Smoke Textiles",
  name: "Asha Rao",
  email: "asha@smoke.test",
  password: "correcthorse1",
  confirmPassword: "correcthorse1",
};

beforeEach(async () => {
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
  requestHeaders.clear();
});

describe("registration and sign-in", () => {
  it("creates the organization, owner, audit row, and session", async () => {
    const outcome = await run(auth.register, OWNER);
    expect(outcome.redirect).toBe("/app");

    const db = getDb();
    const org = db.select().from(schema.organizations).get();
    const user = db.select().from(schema.users).get();
    expect(org?.name).toBe("Smoke Textiles");
    expect(user?.role).toBe("owner");
    expect(user?.passwordHash.startsWith("scrypt$")).toBe(true);
    expect(jar.has("pp_session")).toBe(true);
    expect(db.select().from(schema.auditLog).all()).toHaveLength(1);
  });

  it("rejects a duplicate email without creating a second organization", async () => {
    await run(auth.register, OWNER);
    const outcome = await run(auth.register, { ...OWNER, email: "ASHA@smoke.test" });
    expect(outcome.result).toMatchObject({ ok: false });
    expect(getDb().select().from(schema.organizations).all()).toHaveLength(1);
  });

  it("signs in with the right password and refuses the wrong one", async () => {
    await run(auth.register, OWNER);
    jar.clear();

    const bad = await run(auth.login, { email: OWNER.email, password: "wrong-password" });
    expect(bad.result).toMatchObject({ ok: false });
    expect(jar.has("pp_session")).toBe(false);
    expect(getDb().select().from(schema.loginAttempts).all()).toHaveLength(1);

    const good = await run(auth.login, { email: OWNER.email, password: OWNER.password });
    expect(good.redirect).toBe("/app");
    expect(jar.has("pp_session")).toBe(true);
  });

  it("blocks after ten failed attempts", async () => {
    await run(auth.register, OWNER);
    jar.clear();
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await run(auth.login, { email: OWNER.email, password: `wrong-${attempt}` });
    }
    const blocked = await run(auth.login, { email: OWNER.email, password: OWNER.password });
    expect(blocked.result).toMatchObject({ ok: false });
    expect((blocked.result as { error: string }).error).toContain("Too many attempts");
  });

  it("does not let one client's failures lock out another client", async () => {
    await run(auth.register, OWNER);
    jar.clear();
    requestHeaders.set("x-forwarded-for", "203.0.113.9");
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await run(auth.login, { email: OWNER.email, password: `wrong-${attempt}` });
    }
    requestHeaders.set("x-forwarded-for", "198.51.100.7");
    const good = await run(auth.login, { email: OWNER.email, password: OWNER.password });
    expect(good.redirect).toBe("/app");
  });
});

describe("procurement flow", () => {
  it("records supplier, requirement, quote, outreach, and audit entries", async () => {
    await run(auth.register, OWNER);
    const user = getDb().select().from(schema.users).get()!;

    const supplierOutcome = await run(suppliers.createSupplier, {
      name: "Pune Fabrics",
      contactName: "Vikram",
      phone: "+91 98200 11111",
      email: "vikram@punefabrics.test",
      city: "Pune",
      state: "Maharashtra",
      gstin: "27ABCDE1234F1Z5",
      categories: "cotton fabric, garments",
      verification: "verified",
      notes: "",
    });
    const supplier = getDb().select().from(schema.suppliers).get()!;
    expect(supplierOutcome.redirect).toBe(`/app/suppliers/${supplier.id}`);

    const requirementOutcome = await run(requirements.createRequirement, {
      title: "Cotton T-shirts",
      rawText: "2,000 cotton T-shirts, 180 GSM, round neck.",
      productName: "Cotton T-Shirts",
      specs: "180 GSM, round neck",
      quantity: "2000",
      unit: "pcs",
      targetUnitPrice: "280",
      maxUnitPrice: "",
      deliveryBy: "2026-12-07",
      deliveryLocation: "Pune",
      qualityNotes: "",
    });
    const requirement = getDb().select().from(schema.requirements).get()!;
    expect(requirementOutcome.redirect).toBe(`/app/requirements/${requirement.id}`);
    expect(requirement.productKey).toBe("cotton t shirt");
    expect(requirement.targetUnitPaise).toBe(28_000);
    expect(requirement.status).toBe("sourcing");

    const quoteOutcome = await run(quotes.createQuote, {
      requirementId: requirement.id,
      supplierId: supplier.id,
      rawText: "Rs 280 + 300 freight, GST 5% extra",
      unitPrice: "280",
      gstRate: "5",
      transport: "300",
      packaging: "",
      other: "",
      deliveryDays: "10",
      paymentTerms: "30 days credit",
      moq: "500",
      validity: "",
      specsNote: "",
    });
    expect(quoteOutcome.redirect).toBe(`/app/requirements/${requirement.id}`);

    const stored = queries.getQuotesForRequirement(user.orgId, requirement.id);
    expect(stored).toHaveLength(1);
    expect(stored[0]?.landedTotalPaise).toBe(58_830_000);
    expect(stored[0]?.landedUnitPaise).toBe(29_415);
    expect(queries.getRequirement(user.orgId, requirement.id)?.status).toBe("quoted");

    const outreachOutcome = await run(outreach.draftOutreach, {
      requirementId: requirement.id,
      supplierId: supplier.id,
      channel: "whatsapp",
    });
    expect(outreachOutcome.redirect).toBe(`/app/requirements/${requirement.id}`);
    const thread = getDb().select().from(schema.outreach).get()!;
    expect(thread.message).toContain("Pune Fabrics");
    expect(thread.message).not.toContain("280");

    // Re-drafting an un-sent draft writes an audit row inside a transaction
    await run(outreach.draftOutreach, {
      requirementId: requirement.id,
      supplierId: supplier.id,
      channel: "email",
    });

    const actions = getDb()
      .select()
      .from(schema.auditLog)
      .all()
      .map((entry) => entry.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        "auth.register",
        "supplier.create",
        "requirement.create",
        "quote.create",
        "outreach.create",
        "outreach.redraft",
      ]),
    );

    // Closed / cancelled requirements reject new quotes
    await run(requirements.setRequirementStatus, {
      id: requirement.id,
      status: "closed",
    });
    const closedQuoteRes = await run(quotes.createQuote, {
      requirementId: requirement.id,
      supplierId: supplier.id,
      rawText: "",
      unitPrice: "275",
      gstRate: "5",
      transport: "0",
      packaging: "",
      other: "",
      deliveryDays: "",
      paymentTerms: "",
      moq: "",
      validity: "",
      specsNote: "",
    });
    expect(closedQuoteRes.result).toMatchObject({ ok: false });
  });

  it("rejects a quote whose supplier belongs to another organization", async () => {
    await run(auth.register, OWNER);
    const requirement = getDb().select().from(schema.requirements).get();
    expect(requirement).toBeUndefined();

    await run(requirements.createRequirement, {
      title: "Rice",
      rawText: "500 kg rice",
      productName: "Rice",
      specs: "",
      quantity: "500",
      unit: "kg",
      targetUnitPrice: "",
      maxUnitPrice: "",
      deliveryBy: "",
      deliveryLocation: "",
      qualityNotes: "",
    });
    const created = getDb().select().from(schema.requirements).get()!;

    const otherOrg = randomUUID();
    const now = new Date().toISOString();
    getDb()
      .insert(schema.organizations)
      .values({ id: otherOrg, name: "Other Org", createdAt: now })
      .run();
    const foreignSupplier = randomUUID();
    getDb()
      .insert(schema.suppliers)
      .values({
        id: foreignSupplier,
        orgId: otherOrg,
        name: "Foreign Supplier",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const outcome = await run(quotes.createQuote, {
      requirementId: created.id,
      supplierId: foreignSupplier,
      rawText: "",
      unitPrice: "10",
      gstRate: "0",
      transport: "",
      packaging: "",
      other: "",
      deliveryDays: "",
      paymentTerms: "",
      moq: "",
      validity: "",
      specsNote: "",
    });
    expect(outcome.result).toMatchObject({ ok: false });
    expect(getDb().select().from(schema.quotes).all()).toHaveLength(0);
  });

  it("stops a viewer from writing", async () => {
    await run(auth.register, OWNER);
    const db = getDb();
    const org = db.select().from(schema.organizations).get()!;
    const viewerId = randomUUID();
    const now = new Date().toISOString();
    db.insert(schema.users)
      .values({
        id: viewerId,
        orgId: org.id,
        name: "Vivek Viewer",
        email: "viewer@smoke.test",
        passwordHash: "x",
        role: "viewer",
        createdAt: now,
      })
      .run();
    jar.clear();
    await run(auth.login, { email: OWNER.email, password: OWNER.password });
    db.update(schema.users).set({ role: "viewer" }).run();

    const outcome = await run(requirements.createRequirement, {
      title: "Blocked",
      rawText: "",
      productName: "Blocked",
      specs: "",
      quantity: "1",
      unit: "pcs",
      targetUnitPrice: "",
      maxUnitPrice: "",
      deliveryBy: "",
      deliveryLocation: "",
      qualityNotes: "",
    });
    expect(outcome.result).toMatchObject({ ok: false });
    expect(db.select().from(schema.requirements).all()).toHaveLength(0);
  });

  it("refuses an invalid status transition", async () => {
    await run(auth.register, OWNER);
    await run(requirements.createRequirement, {
      title: "Steel",
      rawText: "",
      productName: "Steel Rods",
      specs: "",
      quantity: "100",
      unit: "kg",
      targetUnitPrice: "",
      maxUnitPrice: "",
      deliveryBy: "",
      deliveryLocation: "",
      qualityNotes: "",
    });
    const created = getDb().select().from(schema.requirements).get()!;

    const skipped = await run(requirements.setRequirementStatus, {
      id: created.id,
      status: "approved",
    });
    expect(skipped.result).toMatchObject({ ok: false });
    expect(getDb().select().from(schema.requirements).get()?.status).toBe("sourcing");

    const valid = await run(requirements.setRequirementStatus, {
      id: created.id,
      status: "cancelled",
    });
    expect(valid.redirect).toBe(`/app/requirements/${created.id}`);
    expect(getDb().select().from(schema.requirements).get()?.status).toBe("cancelled");
  });
});

describe("negotiation and approval policy flow", () => {
  it("runs strategy, rounds, buyer threshold gating, owner approval, and blocks manual approval bypass", async () => {
    await run(auth.register, OWNER);
    const db = getDb();
    const owner = db.select().from(schema.users).get()!;

    // Owner configures a ₹5,00,000 approval threshold
    await run(settings.updateOrganization, {
      name: "Smoke Textiles",
      industry: "Apparel",
      city: "Pune",
      state: "Maharashtra",
      gstin: "",
      approvalThreshold: "500000",
    });

    await run(suppliers.createSupplier, {
      name: "Tirupur Knitwear",
      contactName: "Ramesh",
      phone: "+91 98422 11223",
      email: "sales@tirupur.test",
      city: "Tirupur",
      state: "Tamil Nadu",
      gstin: "",
      categories: "cotton t-shirts",
      verification: "verified",
      notes: "",
    });
    const supplier = db.select().from(schema.suppliers).get()!;

    await run(requirements.createRequirement, {
      title: "Cotton T-shirts — 2,000 pcs",
      rawText: "2,000 cotton T-shirts",
      productName: "Cotton T-Shirts",
      specs: "180 GSM",
      quantity: "2000",
      unit: "pcs",
      targetUnitPrice: "280",
      maxUnitPrice: "295",
      deliveryBy: "2026-12-20",
      deliveryLocation: "Pune",
      qualityNotes: "",
    });
    const req = db.select().from(schema.requirements).get()!;

    await run(quotes.createQuote, {
      requirementId: req.id,
      supplierId: supplier.id,
      rawText: "Rs 290 + 4000 freight, GST 5% extra",
      unitPrice: "290",
      gstRate: "5",
      transport: "4000",
      packaging: "",
      other: "",
      deliveryDays: "12",
      paymentTerms: "50% advance",
      moq: "500",
      validity: "",
      specsNote: "",
    });
    const quote = db.select().from(schema.quotes).get()!;

    // Manual approval transition via setRequirementStatus is blocked
    const manualBypass = await run(requirements.setRequirementStatus, {
      id: req.id,
      status: "approved",
    });
    expect(manualBypass.result).toMatchObject({ ok: false });

    // Start negotiation
    const startOutcome = await run(negotiations.startNegotiation, {
      quoteId: quote.id,
    });
    const neg = db.select().from(schema.negotiations).get()!;
    expect(startOutcome.redirect).toBe(`/app/negotiations/${neg.id}`);
    expect(queries.getRequirement(owner.orgId, req.id)?.status).toBe("negotiating");
    expect(neg.targetUnitPaise).toBe(28_000);
    expect(neg.maxUnitPaise).toBe(29_500);

    // Record buyer counteroffer exceeding walk-away is blocked
    const badOffer = await run(negotiations.recordNegotiationRound, {
      negotiationId: neg.id,
      actor: "buyer",
      kind: "counteroffer",
      unitPrice: "300",
      transport: "4000",
      packaging: "0",
      other: "0",
      deliveryDays: "10",
      paymentTerms: "30 days credit",
      creditDays: "30",
      moq: "2000",
      qualityTerms: "",
      message: "Test",
      rationale: "",
    });
    expect(badOffer.result).toMatchObject({ ok: false });

    // Record valid buyer counteroffer + supplier revised offer
    const buyerRound = await run(negotiations.recordNegotiationRound, {
      negotiationId: neg.id,
      actor: "buyer",
      kind: "counteroffer",
      unitPrice: "262",
      transport: "0",
      packaging: "0",
      other: "0",
      deliveryDays: "10",
      paymentTerms: "30 days credit",
      creditDays: "30",
      moq: "2000",
      qualityTerms: "",
      message: "Counteroffer at ₹262 with free freight",
      rationale: "Target landed cost",
    });
    expect(buyerRound.redirect).toBe(`/app/negotiations/${neg.id}`);

    const supplierRound = await run(negotiations.recordNegotiationRound, {
      negotiationId: neg.id,
      actor: "supplier",
      kind: "supplier_offer",
      unitPrice: "268",
      transport: "0",
      packaging: "0",
      other: "0",
      deliveryDays: "10",
      paymentTerms: "30 days credit",
      creditDays: "30",
      moq: "2000",
      qualityTerms: "",
      message: "Accepted ₹268 with freight waived and 30 days credit",
      rationale: "Supplier counter",
    });
    expect(supplierRound.redirect).toBe(`/app/negotiations/${neg.id}`);

    const updatedNeg = db.select().from(schema.negotiations).get()!;
    expect(updatedNeg.roundCount).toBe(2);
    // 268 * 2000 * 1.05 = 562,800 INR = 56,280,000 paise -> 28,140 paise/unit
    expect(updatedNeg.currentLandedTotalPaise).toBe(56_280_000);
    expect(updatedNeg.currentLandedUnitPaise).toBe(28_140);

    // Switch logged-in user role to buyer and submit agreement > ₹5,00,000 threshold
    db.update(schema.users).set({ role: "buyer" }).run();
    const buyerSubmit = await run(negotiations.submitAgreement, {
      negotiationId: neg.id,
      overrideReason: "",
      outcomeNote: "Ready for approval",
    });
    expect(buyerSubmit.redirect).toBe(`/app/negotiations/${neg.id}`);
    expect(db.select().from(schema.negotiations).get()?.status).toBe("pending_approval");
    expect(db.select().from(schema.requirements).get()?.status).toBe("negotiating");

    // Buyer cannot finalize a pending_approval above threshold
    const buyerSelfApprove = await run(negotiations.submitAgreement, {
      negotiationId: neg.id,
      overrideReason: "",
      outcomeNote: "",
    });
    expect(buyerSelfApprove.redirect).toBe(`/app/negotiations/${neg.id}`);
    expect(db.select().from(schema.negotiations).get()?.status).toBe("pending_approval");

    // Owner approves agreement -> transitions both negotiation and requirement cleanly
    db.update(schema.users).set({ role: "owner" }).run();
    const ownerApprove = await run(negotiations.submitAgreement, {
      negotiationId: neg.id,
      overrideReason: "",
      outcomeNote: "Approved within budget",
    });
    expect(ownerApprove.redirect).toBe(`/app/negotiations/${neg.id}`);

    const finalNeg = db.select().from(schema.negotiations).get()!;
    expect(finalNeg.status).toBe("agreed");
    expect(finalNeg.approvedBy).toBe(owner.id);
    expect(db.select().from(schema.requirements).get()?.status).toBe("approved");

    const history = queries.getSupplierNegotiationHistory(owner.orgId, supplier.id);
    expect(history.pastRecords).toHaveLength(1);
    expect(history.pastRecords[0]?.finalLandedUnitPaise).toBe(28_140);
  });

  it("enforces walk-away override reason and cross-organization isolation", async () => {
    await run(auth.register, OWNER);
    const db = getDb();

    await run(suppliers.createSupplier, {
      name: "Mumbai Mills",
      contactName: "",
      phone: "",
      email: "",
      city: "",
      state: "",
      gstin: "",
      categories: "",
      verification: "unverified",
      notes: "",
    });
    const supplier = db.select().from(schema.suppliers).get()!;

    await run(requirements.createRequirement, {
      title: "Poly bags",
      rawText: "",
      productName: "Poly Bags",
      specs: "",
      quantity: "100",
      unit: "kg",
      targetUnitPrice: "150",
      maxUnitPrice: "160",
      deliveryBy: "",
      deliveryLocation: "",
      qualityNotes: "",
    });
    const req = db.select().from(schema.requirements).get()!;

    await run(quotes.createQuote, {
      requirementId: req.id,
      supplierId: supplier.id,
      rawText: "",
      unitPrice: "170",
      gstRate: "0",
      transport: "0",
      packaging: "",
      other: "",
      deliveryDays: "5",
      paymentTerms: "",
      moq: "",
      validity: "",
      specsNote: "",
    });
    const quote = db.select().from(schema.quotes).get()!;

    // Direct approval above walk-away without reason fails for owner
    const noReason = await run(negotiations.submitAgreement, {
      quoteId: quote.id,
      overrideReason: "",
      outcomeNote: "",
    });
    expect(noReason.result).toMatchObject({ ok: false });

    // Owner with explicit override reason succeeds
    const withReason = await run(negotiations.submitAgreement, {
      quoteId: quote.id,
      overrideReason: "Urgent dispatch required",
      outcomeNote: "Approved with override",
    });
    const neg = db.select().from(schema.negotiations).get()!;
    expect(withReason.redirect).toBe(`/app/negotiations/${neg.id}`);
    expect(neg.overrideReason).toBe("Urgent dispatch required");
    expect(db.select().from(schema.requirements).get()?.status).toBe("approved");

    // Second organization cannot touch Org A's negotiation
    jar.clear();
    await run(auth.register, {
      orgName: "Other Org",
      name: "Riya",
      email: "riya@other.test",
      password: "correcthorse2",
      confirmPassword: "correcthorse2",
    });
    const crossOrg = await run(negotiations.recordNegotiationRound, {
      negotiationId: neg.id,
      actor: "buyer",
      kind: "counteroffer",
      unitPrice: "140",
      transport: "0",
      packaging: "0",
      other: "0",
      deliveryDays: "",
      paymentTerms: "",
      creditDays: "",
      moq: "",
      qualityTerms: "",
      message: "",
      rationale: "",
    });
    expect(crossOrg.result).toMatchObject({ ok: false });
  });
});

describe("purchase lifecycle, four-way reconciliation, and verified memory", () => {
  it("runs PO issuance gating, partial delivery, inspection, duplicate invoice rejection, reconciliation, and updates supplier memory", async () => {
    await run(auth.register, OWNER);
    const db = getDb();
    const owner = db.select().from(schema.users).get()!;

    await run(settings.updateOrganization, {
      name: "Smoke Textiles",
      industry: "Apparel",
      city: "Pune",
      state: "Maharashtra",
      gstin: "",
      approvalThreshold: "588000",
    });

    await run(suppliers.createSupplier, {
      name: "Kaveri Weavers",
      contactName: "Suresh",
      phone: "",
      email: "dispatch@kaveri.test",
      city: "Erode",
      state: "Tamil Nadu",
      gstin: "",
      categories: "cotton t-shirts",
      verification: "verified",
      notes: "",
    });
    const supplier = db.select().from(schema.suppliers).get()!;

    await run(requirements.createRequirement, {
      title: "Cotton T-shirts — 2,000 pcs",
      rawText: "2,000 cotton T-shirts",
      productName: "Cotton T-Shirts",
      specs: "180 GSM",
      quantity: "2000",
      unit: "pcs",
      targetUnitPrice: "280",
      maxUnitPrice: "295",
      deliveryBy: "2026-12-15",
      deliveryLocation: "Pune",
      qualityNotes: "AQL 2.5",
    });
    const req = db.select().from(schema.requirements).get()!;

    await run(quotes.createQuote, {
      requirementId: req.id,
      supplierId: supplier.id,
      rawText: "Rs 280 + 0 freight, GST 5% extra",
      unitPrice: "280",
      gstRate: "5",
      transport: "0",
      packaging: "",
      other: "",
      deliveryDays: "10",
      paymentTerms: "30 days credit",
      moq: "500",
      validity: "",
      specsNote: "",
    });
    const quote = db.select().from(schema.quotes).get()!;

    // Owner approves directly -> creates agreed negotiation
    await run(negotiations.submitAgreement, {
      quoteId: quote.id,
      overrideReason: "",
      outcomeNote: "Agreed at ₹280 + 5% GST",
    });
    const neg = db.select().from(schema.negotiations).get()!;

    // Generate PO
    const poRes = await run(orders.createPurchaseOrder, {
      negotiationId: neg.id,
      promisedDeliveryDate: "2026-12-15",
      deliveryLocation: "Pune",
      notes: "",
    });
    const po = db.select().from(schema.purchaseOrders).get()!;
    expect(poRes.redirect).toBe(`/app/orders/${po.id}`);
    expect(po.status).toBe("draft");
    expect(po.poNumber).toMatch(/^PO-\d{4}-0001$/);
    expect(queries.getSourcingOrderHistory(owner.orgId, req.productKey)).toEqual([]);

    // Requirement quantity/product is locked once an agreement and PO exist
    const lockedEdit = await run(requirements.updateRequirement, {
      id: req.id,
      title: req.title,
      rawText: req.rawText,
      productName: req.productName,
      specs: req.specs,
      quantity: "9999",
      unit: req.unit,
      targetUnitPrice: "400",
      maxUnitPrice: "",
      deliveryBy: req.deliveryBy ?? "",
      deliveryLocation: req.deliveryLocation,
      qualityNotes: req.qualityNotes,
    });
    expect(lockedEdit.result).toMatchObject({ ok: false });
    expect(db.select().from(schema.requirements).get()?.quantity).toBe(req.quantity);

    // Buyer issuing at threshold moves PO to awaiting_approval; owner approves to sent
    db.update(schema.users).set({ role: "buyer" }).run();
    await run(orders.advancePurchaseOrderStatus, { poId: po.id, action: "issue" });
    expect(db.select().from(schema.purchaseOrders).get()?.status).toBe("awaiting_approval");
    expect(queries.getDashboard(owner.orgId).pendingApprovals).toBe(1);

    const buyerApproveBlocked = await run(orders.advancePurchaseOrderStatus, {
      poId: po.id,
      action: "approve",
    });
    expect(buyerApproveBlocked.result).toMatchObject({ ok: false });

    db.update(schema.users).set({ role: "owner" }).run();
    await run(orders.advancePurchaseOrderStatus, { poId: po.id, action: "approve" });
    await run(orders.advancePurchaseOrderStatus, { poId: po.id, action: "acknowledge" });
    expect(db.select().from(schema.purchaseOrders).get()?.status).toBe("acknowledged");
    const issuedAt = db.select().from(schema.purchaseOrders).get()?.issuedAt;
    expect(issuedAt).toBeTruthy();
    expect(queries.getSourcingOrderHistory(owner.orgId, req.productKey)).toEqual([
      { supplierId: supplier.id, count: 1, firstIssuedAt: issuedAt, lastIssuedAt: issuedAt },
    ]);
    expect(queries.getSourcingOrderHistory(owner.orgId, "different product")).toEqual([]);
    expect(queries.getSourcingOrderHistory("other workspace", req.productKey)).toEqual([]);
    db.update(schema.purchaseOrders).set({ promisedDeliveryDate: todayIST() }).run();
    expect(queries.getDashboard(owner.orgId).expectedDeliveries).toBe(1);
    expect(queries.getDashboard("other workspace").expectedDeliveries).toBe(0);
    db.update(schema.purchaseOrders).set({ promisedDeliveryDate: po.promisedDeliveryDate }).run();



    await run(outreach.draftOutreach, { requirementId: req.id, supplierId: supplier.id, channel: "email" });
    const activeOutreach = db.select().from(schema.outreach).get()!;
    await run(outreach.updateOutreach, { id: activeOutreach.id, status: "sent", message: activeOutreach.message });
    await run(integrations.rotateWebhookConfig, {
      whatsappPhoneId: "", inboundEmail: "", rotateToken: "on",
    });
    const token = queries.getOrganizationIntegrations(owner.orgId)?.inboundWebhookToken ?? "";
    const notice = (messageId: string, from: string) => webhook.POST(new NextRequest(
      "http://localhost:3000/api/webhooks/inbound",
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-webhook-token": token },
        body: JSON.stringify({
          channel: "email", externalMessageId: messageId, from,
          subject: po.poNumber, text: "Delivery will be delayed.",
        }),
      },
    ));
    const priorDelivery = db.select().from(schema.purchaseOrders).get();
    expect(await (await notice("delay-from-supplier", "dispatch@kaveri.test")).json())
      .toMatchObject({ processed: 1 });
    expect(await (await notice("delay-from-supplier", "dispatch@kaveri.test")).json())
      .toMatchObject({ processed: 0, duplicates: 1 });
    await notice("delay-from-other-sender", "other@example.test");
    const linked = db.select().from(schema.notifications).all().filter((row) => row.kind === "delay");
    expect(linked).toMatchObject([{ linkUrl: `/app/orders/${po.id}`, entityType: "purchase_order", entityId: po.id }]);
    expect(db.select().from(schema.outreach).get()?.status).toBe("sent");
    expect(db.select().from(schema.purchaseOrders).get()).toEqual(priorDelivery);

    // Partial late delivery: 1950 of 2000 on 2026-12-17 (> 2026-12-15 promised)
    await run(orders.recordDelivery, {
      poId: po.id,
      receivedQuantity: "1950",
      actualDeliveryDate: "2026-12-17",
      delayReported: "true",
      revisedDeliveryDate: "2026-12-24",
      notes: "Short 50 pcs",
    });
    expect(db.select().from(schema.purchaseOrders).get()?.status).toBe("partially_delivered");
    // The supplier's revision does not overwrite the original promise used for on-time metrics
    expect(db.select().from(schema.purchaseOrders).get()?.promisedDeliveryDate).toBe("2026-12-15");
    expect(queries.getDashboard(owner.orgId).delayedOrders).toBe(1);
    expect(queries.getDashboard(owner.orgId).supplierPerformance).toEqual([{
      id: supplier.id, name: supplier.name, measured: 1, onTime: 0,
      firstDelivery: "2026-12-17", lastDelivery: "2026-12-17",
    }]);
    expect(queries.getDashboard("other workspace").supplierPerformance).toEqual([]);


    // Cannot inspect more units than were received
    const overInspect = await run(orders.recordInspection, {
      poId: po.id,
      deliveryId: "",
      inspectedQuantity: "2000",
      acceptedQuantity: "2000",
      defectiveQuantity: "0",
      defectNotes: "",
      inspectorName: "Riya",
      inspectedAt: "2026-12-17",
    });
    expect(overInspect.result).toMatchObject({ ok: false });

    // Quality inspection: 1913 accepted, 37 defective
    await run(orders.recordInspection, {
      poId: po.id,
      deliveryId: "",
      inspectedQuantity: "1950",
      acceptedQuantity: "1913",
      defectiveQuantity: "37",
      defectNotes: "Stitching defect",
      inspectorName: "Riya",
      inspectedAt: "2026-12-17",
    });

    // Invoice for 2000 units -> triggers missing qty + defective + qty mismatch + over-accepted flags
    await run(orders.recordInvoice, {
      poId: po.id,
      invoiceNumber: "inv-2026-99",
      invoiceDate: "2026-12-17",
      invoicedQuantity: "2000",
      invoicedUnitPrice: "280",
      invoicedTax: "28000",
      invoicedExtras: "0",
      notes: "",
    });

    // Duplicate invoice number rejected
    const dupInvoice = await run(orders.recordInvoice, {
      poId: po.id,
      invoiceNumber: "INV-2026-99",
      invoiceDate: "2026-12-18",
      invoicedQuantity: "2000",
      invoicedUnitPrice: "280",
      invoicedTax: "28000",
      invoicedExtras: "0",
      notes: "",
    });
    expect(dupInvoice.result).toMatchObject({ ok: false });

    const rec = db.select().from(schema.reconciliations).get()!;
    expect(rec.status).toBe("discrepancy_open");
    const flags = JSON.parse(rec.flagsJson) as Array<{ code: string }>;
    expect(flags.map((f) => f.code)).toEqual(
      expect.arrayContaining([
        "missing_quantity",
        "defective_goods",
        "invoice_quantity_mismatch",
        "delayed_delivery",
      ]),
    );

    // Completing PO while discrepancy is open is blocked
    const completeBlocked = await run(orders.advancePurchaseOrderStatus, {
      poId: po.id,
      action: "complete",
    });
    expect(completeBlocked.result).toMatchObject({ ok: false });

    // Resolve discrepancy and complete PO -> closes requirement & updates supplier memory
    await run(orders.resolveReconciliation, {
      poId: po.id,
      resolutionNote: "Credit note received for 50 missing and 37 defective units",
    });
    await run(orders.advancePurchaseOrderStatus, { poId: po.id, action: "complete" });
    expect(db.select().from(schema.purchaseOrders).get()?.status).toBe("completed");
    expect(db.select().from(schema.requirements).get()?.status).toBe("closed");

    const verified = queries.getSupplierVerifiedMetrics(owner.orgId, supplier.id);
    expect(verified.measuredDeliveries).toBe(1);
    expect(verified.onTimeDeliveryRate).toBe(0);
    expect(verified.inspectedUnits).toBe(1950);
    expect(verified.defectiveUnits).toBe(37);
    expect(verified.defectRateBp).toBe(190);
    expect(verified.completedOrderCount).toBe(1);

    // Price memory uses achieved PO landed unit price without double-counting
    const observations = queries.getBenchmarkObservations(owner.orgId, req.productKey);
    expect(observations).toHaveLength(1);
    expect(observations[0]?.unitPaise).toBe(29_400);
  });
});

function minimalPdfFile(fileName: string, lines: string[]): File {
  const body = lines.map((l, idx) => `${idx === 0 ? "" : "T* "}(${l}) Tj`).join(" ");
  const stream = `BT /F1 12 Tf 72 720 Td ${body} ET`;
  const pdf = `%PDF-1.4\n1 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n%%EOF\n`;
  return new File([Buffer.from(pdf, "latin1")], fileName, { type: "application/pdf" });
}

describe("phase 4 extraction, webhooks, channels, and notifications", () => {
  it("extracts PDF quotes and invoices with mandatory review before saving", async () => {
    await run(auth.register, OWNER);
    await run(suppliers.createSupplier, {
      name: "Apex Packagers",
      contactName: "Ramesh",
      email: "quotes@apex.test",
      phone: "9876543210",
      city: "Delhi",
      state: "Delhi",
      gstin: "",
      categories: "packaging",
      verification: "verified",
      notes: "",
    });
    await run(requirements.createRequirement, {
      title: "Kraft Sleeves",
      rawText: "100 pcs kraft sleeves 300 GSM",
      productName: "Kraft Sleeves",
      specs: "300 GSM",
      quantity: "100",
      unit: "pcs",
      targetUnitPrice: "250",
      maxUnitPrice: "",
      deliveryBy: "2026-12-20",
      deliveryLocation: "Delhi",
      qualityNotes: "",
    });

    const db = getDb();
    const supplier = db.select().from(schema.suppliers).get()!;
    const req = db.select().from(schema.requirements).get()!;

    const qFd = new FormData();
    qFd.set("requirementId", req.id);
    qFd.set("supplierId", supplier.id);
    qFd.set(
      "file",
      minimalPdfFile("apex-quote.pdf", [
        "Unit Rate: Rs 240.00 per pcs",
        "18% GST extra, delivery within 7 days",
      ]),
    );
    const extracted = await integrations.extractDocumentForQuote(qFd);
    expect(extracted.ok).toBe(true);
    if (extracted.ok) {
      expect(extracted.provider).toBe("deterministic_pdf");
      expect(extracted.fields.unitPricePaise).toBe(24_000);
      expect(extracted.fields.deliveryDays).toBe(7);
      // Extraction alone does not save any quote row
      expect(db.select().from(schema.quotes).all()).toHaveLength(0);

      await run(quotes.createQuote, {
        requirementId: req.id,
        supplierId: supplier.id,
        documentId: extracted.documentId,
        rawText: extracted.extractedText,
        unitPrice: "240",
        gstRate: "18",
        transport: "0",
        packaging: "",
        other: "",
        deliveryDays: "7",
        paymentTerms: "30 days credit",
        moq: "",
        validity: "",
        specsNote: "",
      });
    }

    const savedQuote = db.select().from(schema.quotes).get()!;
    const docAfterQuote = db.select().from(schema.documentUploads).get()!;
    expect(savedQuote).toBeDefined();
    expect(docAfterQuote.status).toBe("confirmed");
    expect(docAfterQuote.linkedEntityId).toBe(savedQuote.id);

    // Agree & issue PO then test PDF invoice extraction -> recordInvoice confirmation
    await run(negotiations.submitAgreement, {
      quoteId: savedQuote.id,
      overrideReason: "",
      outcomeNote: "Agreed from PDF quote",
    });
    const neg = db.select().from(schema.negotiations).get()!;
    await run(orders.createPurchaseOrder, {
      negotiationId: neg.id,
      promisedDeliveryDate: "2026-12-20",
      deliveryLocation: "Delhi",
      notes: "",
    });
    const po = db.select().from(schema.purchaseOrders).get()!;
    await run(orders.advancePurchaseOrderStatus, { poId: po.id, action: "issue" });

    const iFd = new FormData();
    iFd.set("poId", po.id);
    iFd.set(
      "file",
      minimalPdfFile("inv-pdf.pdf", [
        "Tax Invoice",
        "Invoice No: INV-PDF-01",
        "Invoice Date: 2026-12-08",
        "Qty: 100 pcs",
        "Unit Rate: Rs 240.00",
        "GST: Rs 4320.00",
      ]),
    );
    const invExtracted = await integrations.extractDocumentForInvoice(iFd);
    expect(invExtracted.ok).toBe(true);
    if (invExtracted.ok) {
      expect(invExtracted.fields.invoiceNumber).toBe("INV-PDF-01");
      expect(invExtracted.fields.invoicedQuantity).toBe(100);
      expect(invExtracted.fields.invoicedTaxPaise).toBe(432_000);
      expect(db.select().from(schema.invoices).all()).toHaveLength(0);

      await run(orders.recordInvoice, {
        poId: po.id,
        documentId: invExtracted.documentId,
        invoiceNumber: invExtracted.fields.invoiceNumber,
        invoiceDate: invExtracted.fields.invoiceDate,
        invoicedQuantity: String(invExtracted.fields.invoicedQuantity),
        invoicedUnitPrice: "240",
        invoicedTax: "4320",
        invoicedExtras: "0",
        notes: "",
      });
    }
    expect(db.select().from(schema.invoices).all()).toHaveLength(1);
    const invDoc = db
      .select()
      .from(schema.documentUploads)
      .all()
      .find((d) => d.kind === "invoice");
    expect(invDoc?.status).toBe("confirmed");
  });

  it("ingests inbound webhooks idempotently, updates outreach, and confirms to quote", async () => {
    await run(auth.register, OWNER);
    await run(suppliers.createSupplier, {
      name: "Mehta Paper",
      contactName: "Suresh",
      email: "sales@mehtapaper.test",
      phone: "9811122233",
      city: "Mumbai",
      state: "Maharashtra",
      gstin: "",
      categories: "cartons",
      verification: "verified",
      notes: "",
    });
    await run(requirements.createRequirement, {
      title: "Mailer Cartons",
      rawText: "500 pcs 5-ply mailer cartons",
      productName: "Mailer Cartons",
      specs: "5 ply",
      quantity: "500",
      unit: "pcs",
      targetUnitPrice: "45",
      maxUnitPrice: "",
      deliveryBy: "2026-12-22",
      deliveryLocation: "Mumbai",
      qualityNotes: "",
    });

    const db = getDb();
    const owner = db.select().from(schema.users).get()!;
    const supplier = db.select().from(schema.suppliers).get()!;
    const reqRow = db.select().from(schema.requirements).get()!;

    // Draft and mark outreach sent so webhook reply marks it responded
    await run(outreach.draftOutreach, {
      requirementId: reqRow.id,
      supplierId: supplier.id,
      channel: "email",
    });
    const outreachRow = db.select().from(schema.outreach).get()!;
    await run(outreach.updateOutreach, {
      id: outreachRow.id,
      status: "sent",
      message: outreachRow.message,
    });

    await run(integrations.rotateWebhookConfig, {
      whatsappPhoneId: "123456",
      inboundEmail: "inbound@smoke.test",
      rotateToken: "on",
    });
    const token = queries.getOrganizationIntegrations(owner.orgId)?.inboundWebhookToken ?? "";
    expect(token.length).toBeGreaterThan(20);

    // Reject bad webhook token
    const badRes = await webhook.POST(
      new NextRequest("http://localhost:3000/api/webhooks/inbound", {
        method: "POST",
        headers: { "content-type": "application/json", "x-webhook-token": "wrong" },
        body: JSON.stringify({
          channel: "email",
          externalMessageId: "email-1",
          from: "sales@mehtapaper.test",
          text: "Rs 42 per pcs, 18% GST extra",
        }),
      }),
    );
    expect(badRes.status).toBe(401);

    const payloadBody = JSON.stringify({
      channel: "email",
      externalMessageId: "email-msg-99",
      from: "Mehta Sales <sales@mehtapaper.test>",
      subject: "Quote for Mailer Cartons",
      text: "Rs 42 per pcs. 18% GST extra. Delivery within 5 days.",
    });

    const okRes = await webhook.POST(
      new NextRequest("http://localhost:3000/api/webhooks/inbound", {
        method: "POST",
        headers: { "content-type": "application/json", "x-webhook-token": token },
        body: payloadBody,
      }),
    );
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ ok: true, processed: 1, duplicates: 0 });

    // Duplicate delivery is ignored idempotently
    const dupRes = await webhook.POST(
      new NextRequest("http://localhost:3000/api/webhooks/inbound", {
        method: "POST",
        headers: { "content-type": "application/json", "x-webhook-token": token },
        body: payloadBody,
      }),
    );
    expect(dupRes.status).toBe(200);
    expect(await dupRes.json()).toEqual({ ok: true, processed: 0, duplicates: 1 });

    // Outreach auto-marked responded and unread notification persisted
    expect(db.select().from(schema.outreach).get()?.status).toBe("responded");
    expect(queries.getUnreadNotificationCount(owner.orgId, "owner")).toBe(1);

    const inboundRow = db.select().from(schema.inboundMessages).get()!;
    expect(inboundRow.supplierId).toBe(supplier.id);
    expect(inboundRow.status).toBe("pending_review");

    // Confirm inbound message into an official quote
    await run(integrations.confirmInboundAsQuote, {
      inboundId: inboundRow.id,
      requirementId: reqRow.id,
      supplierId: supplier.id,
      unitPrice: "42",
      gstRate: "18",
      deliveryDays: "5",
      paymentTerms: "15 days credit",
    });

    expect(db.select().from(schema.inboundMessages).get()?.status).toBe("confirmed");
    expect(db.select().from(schema.quotes).all()).toHaveLength(1);

    // Channel dispatch when env creds are missing fails honestly and logs retryable record
    const sendRes = await run(integrations.sendChannelMessage, {
      entityType: "outreach",
      entityId: outreachRow.id,
      channel: "email",
    });
    expect(sendRes.result).toMatchObject({ ok: false });
    expect(db.select().from(schema.outboundMessages).get()?.status).toBe("failed");

    // Notification read clears badge
    await integrations.markAllNotificationsRead();
    expect(queries.getUnreadNotificationCount(owner.orgId, "owner")).toBe(0);

    // A second workspace cannot claim the same WhatsApp phone number ID
    await run(auth.register, {
      ...OWNER,
      orgName: "Other WhatsApp Workspace",
      email: "other-wa@example.test",
    });
    const duplicatePhone = await run(integrations.rotateWebhookConfig, {
      whatsappPhoneId: "123456",
      inboundEmail: "",
      rotateToken: "off",
    });
    expect(duplicatePhone.result).toMatchObject({ ok: false });
  });
});

it("records eligible outreach follow-ups once and retains the original thread", async () => {
  await run(auth.register, OWNER);
  const db = getDb();
  const buyer = db.select().from(schema.users).get()!;
  const timestamp = new Date().toISOString();
  db.insert(schema.suppliers).values({
    id: "follow-up-supplier", orgId: buyer.orgId, name: "Sample supplier",
    createdAt: timestamp, updatedAt: timestamp,
  }).run();
  db.insert(schema.requirements).values({
    id: "follow-up-requirement", orgId: buyer.orgId, createdBy: buyer.id,
    title: "Kraft boxes", productName: "Kraft boxes", productKey: "kraft box",
    quantity: 100, createdAt: timestamp, updatedAt: timestamp,
  }).run();
  await run(outreach.draftOutreach, {
    requirementId: "follow-up-requirement", supplierId: "follow-up-supplier", channel: "email",
  });
  const draft = db.select().from(schema.outreach).get()!;
  const values = { outreachId: draft.id, submissionId: randomUUID(), channel: "phone", notes: "  Left a voicemail.  " };
  expect((await run(outreach.recordOutreachFollowUp, values)).result).toMatchObject({ ok: false });

  await run(outreach.updateOutreach, { id: draft.id, status: "sent", message: draft.message });
  const sent = db.select().from(schema.outreach).get()!;
  expect(queries.getDashboard(buyer.orgId).awaitingReply).toBe(1);
  db.update(schema.users).set({ role: "viewer" }).run();
  expect((await run(outreach.recordOutreachFollowUp, values)).result).toMatchObject({ ok: false });

  db.update(schema.users).set({ role: "buyer" }).run();
  await run(outreach.recordOutreachFollowUp, values);
  await run(outreach.recordOutreachFollowUp, values);
  expect(queries.getOutreachFollowUpsForRequirement(buyer.orgId, draft.requirementId)).toMatchObject([
    { outreachId: draft.id, channel: "phone", notes: "Left a voicemail.", recordedBy: buyer.id, recorderName: buyer.name },
  ]);
  expect(db.select().from(schema.outreach).get()).toEqual(sent);

  await run(outreach.updateOutreach, { id: draft.id, status: "no_response", message: sent.message });
  expect(queries.getDashboard(buyer.orgId).awaitingReply).toBe(0);
  await run(outreach.recordOutreachFollowUp, { ...values, submissionId: randomUUID(), notes: "" });
  expect(queries.getOutreachFollowUpsForRequirement(buyer.orgId, draft.requirementId)).toHaveLength(2);

  db.update(schema.requirements).set({ status: "cancelled" }).run();
  expect((await run(outreach.recordOutreachFollowUp, { ...values, submissionId: randomUUID() })).result)
    .toMatchObject({ ok: false });
  db.update(schema.requirements).set({ status: "sourcing" }).run();
  await run(outreach.updateOutreach, { id: draft.id, status: "responded", message: sent.message });
  expect((await run(outreach.recordOutreachFollowUp, { ...values, submissionId: randomUUID() })).result)
    .toMatchObject({ ok: false });
  expect(queries.getOutreachFollowUpsForRequirement(buyer.orgId, draft.requirementId)).toHaveLength(2);

  await run(auth.register, { ...OWNER, orgName: "Isolated workspace", email: "other-follow-up@example.test" });
  const other = db.select().from(schema.users).all().find((user) => user.id !== buyer.id)!;
  expect((await run(outreach.recordOutreachFollowUp, values)).result).toMatchObject({ ok: false });
  expect(queries.getOutreachFollowUpsForRequirement(other.orgId, draft.requirementId)).toEqual([]);
  const audit = db.select().from(schema.auditLog).all().filter((row) => row.action === "outreach.follow_up_recorded");
  expect(audit).toHaveLength(2);
  expect(audit.every((row) => row.userId === buyer.id && row.orgId === buyer.orgId)).toBe(true);
});

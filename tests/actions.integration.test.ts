import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Drives the real server actions against an in-memory database.
 * Next's request-scoped APIs are replaced with a cookie jar and a redirect
 * sentinel so the action bodies run unmodified.
 */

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
const requirements = await import("@/app/actions/requirements");
const suppliers = await import("@/app/actions/suppliers");
const quotes = await import("@/app/actions/quotes");
const outreach = await import("@/app/actions/outreach");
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
      ]),
    );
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

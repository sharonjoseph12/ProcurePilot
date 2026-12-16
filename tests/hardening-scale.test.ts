import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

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

const auth = await import("@/app/actions/auth");
const settings = await import("@/app/actions/settings");
const team = await import("@/app/actions/team");
const integrations = await import("@/app/actions/integrations");
const health = await import("@/app/api/health/route");
const webhook = await import("@/app/api/webhooks/inbound/route");
const { getDb, createDb } = await import("@/lib/db");
const schema = await import("@/lib/db/schema");
const queries = await import("@/lib/queries");
const { consumeRateLimit } = await import("@/lib/rate-limit");
const { createSqliteBackup, verifyBackupAndRestoreDrill } = await import("@/lib/backup");
const { exportSqliteToPgSql } = await import("@/lib/db/pg-export");
const { PG_TABLE_ORDER, pgSchema } = await import("@/lib/db/postgres-schema");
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
  requestHeaders.clear();
});

describe("phase 5 hardening, team rbac, rate limiting, and scale", () => {
  it("supports team invitations, role controls, last-owner guard, and instant session revocation", async () => {
    await run(auth.register, {
      orgName: "Scale Fabrics",
      name: "Kavita Owner",
      email: "kavita@scale.test",
      password: "correcthorse1",
      confirmPassword: "correcthorse1",
    });

    const db = getDb();
    const owner = db.select().from(schema.users).get()!;
    const ownerCookieA = jar.get("pp_session")!;

    // Invite a buyer
    const inviteRes = await team.inviteTeamMember(
      { ok: true },
      form({ email: "buyer@scale.test", role: "buyer" }),
    );
    expect(inviteRes.ok).toBe(true);
    const rawToken =
      inviteRes.ok && inviteRes.inviteUrl
        ? inviteRes.inviteUrl.replace("/invite/", "")
        : "";
    expect(rawToken.length).toBeGreaterThan(20);

    // Buyer accepts invite (separate cookie jar)
    jar.clear();
    const acceptRes = await run(team.acceptInvitation, {
      token: rawToken,
      name: "Arjun Buyer",
      password: "correcthorse2",
      confirmPassword: "correcthorse2",
    });
    expect(acceptRes.redirect).toBe("/app");
    const buyerCookie = jar.get("pp_session")!;
    expect(buyerCookie).toBeTruthy();

    const members = queries.getTeamMembers(owner.orgId);
    expect(members).toHaveLength(2);
    const buyer = members.find((m) => m.email === "buyer@scale.test")!;
    expect(buyer.role).toBe("buyer");

    // Non-owner cannot invite members or change roles
    await expect(
      run(team.inviteTeamMember, { email: "third@scale.test", role: "viewer" }),
    ).resolves.toMatchObject({ redirect: "/app/settings?error=owner-only" });

    // Switch back to owner session: test role update & last-owner safeguard
    jar.set("pp_session", ownerCookieA);
    await team.updateMemberRole(IDLE, form({ userId: buyer.id, role: "viewer" }));
    expect(
      queries.getTeamMembers(owner.orgId).find((m) => m.id === buyer.id)?.role,
    ).toBe("viewer");

    // Cannot demote self (last owner)
    const selfDemote = await team.updateMemberRole(
      IDLE,
      form({ userId: owner.id, role: "buyer" }),
    );
    expect(selfDemote.ok).toBe(false);

    // Disable buyer -> immediately invalidates buyer session and blocks sign-in
    await team.setMemberDisabled(IDLE, form({ userId: buyer.id, action: "disable" }));
    expect(
      db.select().from(schema.sessions).all().some((s) => s.userId === buyer.id),
    ).toBe(false);

    jar.set("pp_session", buyerCookie);
    const disabledLogin = await run(auth.login, {
      email: "buyer@scale.test",
      password: "correcthorse2",
    });
    expect(disabledLogin.result).toMatchObject({ ok: false });

    // Owner password change revokes all prior DB session tokens for owner
    jar.set("pp_session", ownerCookieA);
    const ownerSessionRowsBefore = db.select().from(schema.sessions).all();
    expect(ownerSessionRowsBefore).toHaveLength(1);
    const oldSessionHash = ownerSessionRowsBefore[0]!.id;

    await run(settings.changePassword, {
      currentPassword: "correcthorse1",
      newPassword: "newcorrecthorse1",
      confirmPassword: "newcorrecthorse1",
    });
    const ownerSessionRowsAfter = db.select().from(schema.sessions).all();
    expect(ownerSessionRowsAfter).toHaveLength(1);
    expect(ownerSessionRowsAfter[0]!.id).not.toBe(oldSessionHash);

    // Owner updates SSO readiness metadata cleanly
    await team.updateSsoConfig(
      IDLE,
      form({
        ssoDomain: "scale.test",
        ssoProvider: "oidc",
        ssoIssuerUrl: "https://idp.scale.test/oauth2",
        ssoEnabled: "on",
      }),
    );
    expect(queries.getSsoConfig(owner.orgId)?.ssoEnabled).toBe(true);
  });

  it("enforces durable rate limiting and reports readiness via /api/health", async () => {
    const key = `test:${randomUUID()}`;
    for (let i = 0; i < 3; i += 1) {
      expect(consumeRateLimit({ key, limit: 3, windowMs: 60_000 }).allowed).toBe(true);
    }
    const blocked = consumeRateLimit({ key, limit: 3, windowMs: 60_000 });
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);

    await run(auth.register, {
      orgName: "Health Co",
      name: "Owner",
      email: "owner@health.test",
      password: "correcthorse1",
      confirmPassword: "correcthorse1",
    });
    await run(integrations.rotateWebhookConfig, {
      whatsappPhoneId: "",
      inboundEmail: "",
      rotateToken: "on",
    });
    const token =
      queries.getOrganizationIntegrations(
        getDb().select().from(schema.organizations).get()!.id,
      )?.inboundWebhookToken ?? "";

    // Hit /api/health
    const healthRes = await health.GET();
    expect(healthRes.status).toBe(200);
    const healthBody = (await healthRes.json()) as { status: string; integrityOk: boolean };
    expect(healthBody.status).toBe("ok");
    expect(healthBody.integrityOk).toBe(true);

    // Exceed webhook rate limit -> HTTP 429 + telemetry recorded
    const prefixKey = `webhook:tok:${token.slice(0, 12)}`;
    getDb()
      .insert(schema.rateLimits)
      .values({ key: prefixKey, count: 60, resetAt: Date.now() + 60_000 })
      .run();

    const limitedRes = await webhook.POST(
      new NextRequest("http://localhost:3000/api/webhooks/inbound", {
        method: "POST",
        headers: { "content-type": "application/json", "x-webhook-token": token },
        body: JSON.stringify({
          channel: "email",
          externalMessageId: "rl-test",
          from: "x@test.in",
          text: "Rs 100",
        }),
      }),
    );
    expect(limitedRes.status).toBe(429);
    expect(limitedRes.headers.get("retry-after")).toBeTruthy();
  });

  it("performs online SQLite backup, verified restore drill, PG export parity, and 100-op WAL load", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pp-p5-drill-"));
    const livePath = path.join(dir, "live.db");
    const backupPath = path.join(dir, "backup.db");
    const restoredPath = path.join(dir, "restored.db");

    const { db, sqlite } = createDb(livePath);
    try {
      const orgId = randomUUID();
      const userId = randomUUID();
      const now = new Date().toISOString();
      db.insert(schema.organizations).values({ id: orgId, name: "Drill Corp", createdAt: now }).run();
      db.insert(schema.users)
        .values({
          id: userId,
          orgId,
          name: "Asha",
          email: "asha@drill.test",
          passwordHash: "x",
          role: "owner",
          createdAt: now,
        })
        .run();

      // 100 concurrent WAL writes/reads under SLO budget (< 2000ms)
      const loadStart = Date.now();
      await Promise.all(
        Array.from({ length: 100 }, (_, i) =>
          Promise.resolve().then(() => {
            db.insert(schema.suppliers)
              .values({
                id: randomUUID(),
                orgId,
                name: `Load Supplier ${i}`,
                createdAt: now,
                updatedAt: now,
              })
              .run();
          }),
        ),
      );
      const loadMs = Date.now() - loadStart;
      expect(loadMs).toBeLessThan(2000);

      // Export Postgres SQL and verify schema parity
      const pgKeys = Object.keys(pgSchema).length;
      const sqliteKeys = Object.keys(schema.schema).length;
      expect(pgKeys).toBe(sqliteKeys);
      expect(PG_TABLE_ORDER).toHaveLength(sqliteKeys);
      expect(PG_TABLE_ORDER.indexOf("inbound_messages")).toBeLessThan(PG_TABLE_ORDER.indexOf("negotiation_rounds"));
      expect(pgSchema.negotiationRounds.inboundId.name).toBe("inbound_id");
      expect(pgSchema.inboundMessages.requirementId.name).toBe("requirement_id");

      const { sql, tableCounts } = exportSqliteToPgSql(sqlite);
      expect(tableCounts.suppliers).toBe(100);
      expect(sql).toContain('INSERT INTO "suppliers"');
      expect(sql).toContain("COMMIT;");
    } finally {
      sqlite.close();
    }

    const backupReport = await createSqliteBackup(livePath, backupPath);
    expect(backupReport.integrityOk).toBe(true);
    expect(backupReport.rowCounts.suppliers).toBe(100);

    const drillReport = await verifyBackupAndRestoreDrill(backupPath, restoredPath);
    expect(drillReport.ok).toBe(true);
    expect(drillReport.fkViolations).toBe(0);
    expect(drillReport.parityOk).toBe(true);
    expect(drillReport.rowCounts.suppliers).toBe(100);

    fs.rmSync(dir, { recursive: true, force: true });
  });
});

it("reports missing storage without creating a database or exposing its path", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pp-health-"));
  const database = path.join(root, "missing.db");
  const uploads = path.join(root, "uploads");
  vi.stubEnv("DATABASE_PATH", database);
  vi.stubEnv("UPLOAD_DIR", uploads);
  try {
    fs.mkdirSync(uploads);
    const missing = await health.GET();
    expect(missing.status).toBe(503);
    expect(await missing.text()).not.toContain(root);
    expect(fs.existsSync(database)).toBe(false);
    createDb(database).sqlite.close();
    expect((await health.GET()).status).toBe(200);
    fs.rmdirSync(uploads);
    expect((await health.GET()).status).toBe(503);
  } finally {
    vi.unstubAllEnvs();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

it("serves original files only within the authenticated workspace", async () => {
  const { GET } = await import("@/app/api/documents/[id]/route");
  const { storeUploadFile } = await import("@/lib/document-extract");
  const { getSessionUser } = await import("@/lib/session");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pp-original-"));
  vi.stubEnv("UPLOAD_DIR", root);
  const request = new Request("http://localhost/api/documents/original");
  const context = { params: Promise.resolve({ id: "original" }) };
  try {
    expect((await GET(request, context)).status).toBe(401);
    await run(auth.register, {
      orgName: "Originals", name: "Asha", email: "originals@test.invalid",
      password: "correcthorse1", confirmPassword: "correcthorse1",
    });
    const user = (await getSessionUser())!;
    const content = Buffer.from("%PDF-1.4 original document");
    const file = storeUploadFile({ orgId: user.orgId, docId: "original", fileName: "quote.pdf", buffer: content });
    const date = new Date().toISOString();
    const db = getDb();
    db.insert(schema.documentUploads).values({
      id: "original", orgId: user.orgId, kind: "quote", fileName: "quote.pdf", mimeType: "application/pdf",
      byteSize: content.length, ...file, createdAt: date, updatedAt: date,
    }).run();
    const original = await GET(request, context);
    expect(original.status).toBe(200);
    expect(original.headers.get("content-disposition")).toBe('attachment; filename="quote.pdf"');
    expect(Buffer.from(await original.arrayBuffer())).toEqual(content);
    fs.unlinkSync(file.storagePath);
    expect((await GET(request, context)).status).toBe(404);
    const otherPath = `${root}-outside.pdf`;
    try {
      fs.writeFileSync(otherPath, content);
      fs.symlinkSync(otherPath, file.storagePath);
      expect((await GET(request, context)).status).toBe(404);
    } finally {
      fs.rmSync(otherPath, { force: true });
    }
    fs.unlinkSync(file.storagePath);
    fs.writeFileSync(file.storagePath, content);
    await run(auth.register, {
      orgName: "Other workspace", name: "Bina", email: "other-original@test.invalid",
      password: "correcthorse1", confirmPassword: "correcthorse1",
    });
    expect((await GET(request, context)).status).toBe(404);
  } finally {
    vi.unstubAllEnvs();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

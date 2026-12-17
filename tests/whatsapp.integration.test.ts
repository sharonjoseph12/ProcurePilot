import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * End to end over WhatsApp: real server actions + the real webhook route,
 * signed Meta payloads, an in-memory database and a fake Meta Graph API.
 */

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => jar.has(name) ? { name, value: jar.get(name) as string } : undefined,
    set: (name: string, value: string) => jar.set(name, value),
    delete: (name: string) => jar.delete(name),
  }),
  headers: async () => ({ get: () => null }),
}));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(`REDIRECT:${url}`); } }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
// Run after() work inline-but-tracked so the test can await it.
const background: Promise<unknown>[] = [];
vi.mock("next/server", async original => ({
  ...(await original<typeof import("next/server")>()),
  after: (job: () => unknown) => { background.push(Promise.resolve().then(job)); },
}));

process.env.DATABASE_PATH = ":memory:";
process.env.WHATSAPP_ACCESS_TOKEN = "test-token";
process.env.WHATSAPP_PHONE_NUMBER_ID = "1000";
process.env.WHATSAPP_APP_SECRET = "app-secret";
process.env.WHATSAPP_VERIFY_TOKEN = "verify-me";
process.env.WHATSAPP_API_BASE = "http://127.0.0.1:9";
delete process.env.LOCAL_AI; // Deterministic: rules only, no model.

// Fake Meta Graph API.
const sent: { to: string; body: string }[] = [];
let reject: { status: number; code: number } | null = null;
const realFetch = globalThis.fetch;
vi.stubGlobal("fetch", async (url: string | URL, init?: RequestInit) => {
  const href = String(url);
  if (!href.startsWith("http://127.0.0.1:9/")) return realFetch(url, init);
  if (reject) {
    const failure = reject;
    reject = null;
    return new Response(JSON.stringify({ error: { code: failure.code, message: "rejected" } }), { status: failure.status });
  }
  const body = JSON.parse(String(init?.body));
  sent.push({ to: body.to, body: body.text.body });
  return new Response(JSON.stringify({ messages: [{ id: "wamid.out." + sent.length }] }), { status: 200 });
});

const auth = await import("@/app/actions/auth");
const buying = await import("@/app/actions/buying");
const route = await import("@/app/api/webhooks/whatsapp/route");
const { getDb } = await import("@/lib/db");
const schema = await import("@/lib/db/schema");

const SUPPLIER = "919845012345";
let inbound = 0;

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}
async function run(action: (state: never, data: FormData) => Promise<unknown>, values: Record<string, string>) {
  try { return { result: await action({ ok: false } as never, form(values)) }; } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.startsWith("REDIRECT:")) return { redirect: message.slice(9) };
    throw error;
  }
}

function payload(text: string, from = SUPPLIER, id = "wamid.in." + ++inbound) {
  return { object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: {
    metadata: { phone_number_id: "1000" },
    messages: [{ id, from, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: text } }],
  } }] }] };
}
async function deliver(body: unknown, secret = "app-secret") {
  const raw = JSON.stringify(body);
  const signature = "sha256=" + createHmac("sha256", secret).update(raw).digest("hex");
  const response = await route.POST(new NextRequest("http://localhost/api/webhooks/whatsapp", {
    method: "POST", body: raw, headers: { "x-hub-signature-256": signature, "content-type": "application/json" },
  }));
  await Promise.all(background.splice(0));
  return response;
}
const thread = () => getDb().select().from(schema.buyingThreads).get()!;

async function startRequest() {
  await run(auth.register as never, { orgName: "Demo Co", name: "Asha", email: "asha@demo.test",
    password: "correcthorse1", confirmPassword: "correcthorse1" });
  const added = await run(buying.addContact as never, { name: "Ravi Hardware", phone: "+91 98450 12345" });
  const supplierId = added.redirect!.split("supplier=")[1]!;
  const outcome = await run(buying.requestPrice as never, { id: crypto.randomUUID(), supplier: supplierId,
    channel: "whatsapp", material: "Steel screws", quantity: "500", mrp: "40", limit: "50" });
  expect(outcome.redirect).toBe("/app/inbox");
}

beforeAll(() => { getDb(); });
beforeEach(() => {
  const db = getDb();
  for (const table of [schema.auditLog, schema.buyingThreads, schema.sessions, schema.suppliers, schema.users, schema.organizations])
    db.delete(table).run();
  jar.clear(); sent.length = 0; reject = null;
});

describe("WhatsApp negotiation", () => {
  it("negotiates twice, settles, collects UPI and places the order, all over WhatsApp", async () => {
    await startRequest();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: SUPPLIER });
    expect(sent[0]!.body).toMatch(/best all-inclusive price per piece for 500 pcs of Steel screws/);

    const timer = Date.now();
    await deliver(payload("Hi, we can do ₹54 per piece"));
    expect(thread().data).toMatchObject({ phase: "quote", rounds: 1, price: 5400 });
    expect(sent.at(-1)!.body).toMatch(/Could you do ₹38\.00\/pc/);
    expect(Date.now() - timer).toBeLessThan(2000);

    await deliver(payload("48"));
    expect(thread().data).toMatchObject({ phase: "quote", rounds: 2, price: 4800 });
    expect(sent.at(-1)!.body).toMatch(/final proposal is ₹40\.00\/pc/);

    await deliver(payload("Final ₹43"));
    expect(thread().data).toMatchObject({ phase: "decision", price: 4300 });
    expect(sent).toHaveLength(3); // No message after the final offer until the buyer decides.

    const row = thread();
    await run(buying.choosePurchase as never, { id: row.id, revision: String(row.revision), action: "confirm" });
    expect(thread().data.phase).toBe("method");
    expect(sent.at(-1)!.body).toMatch(/Confirmed ✅ 500 pcs of Steel screws at ₹43\.00\/pc, total ₹21500\.00/);

    await deliver(payload("pay to ravi.hw@okaxis please"));
    const payable = thread();
    expect(payable.data.phase).toBe("pay");
    expect(new URL(payable.data.payment!.url).searchParams.get("am")).toBe("21500.00");

    await run(buying.choosePurchase as never, { id: payable.id, revision: String(payable.revision), action: "paid" });
    expect(thread().data.phase).toBe("placed");
    expect(thread().data.messages.filter(m => m.from === "supplier")).toHaveLength(4);
  });

  it("asks for clarification on WhatsApp when a reply is unclear", async () => {
    await startRequest();
    await deliver(payload("₹40 plus GST and delivery extra"));
    expect(thread().data).toMatchObject({ phase: "quote", rounds: 0, asks: 1 });
    expect(sent.at(-1)!.body).toMatch(/Sorry, I couldn't read that/);
    await deliver(payload("₹41 per piece"));
    expect(thread().data).toMatchObject({ rounds: 1, price: 4100 });
  });

  it("ignores redeliveries, other numbers and forged signatures", async () => {
    await startRequest();
    const message = payload("₹54", SUPPLIER, "wamid.dup");
    await Promise.all([deliver(message), deliver(message)]);
    expect(sent).toHaveLength(2);
    expect(thread().data.rounds).toBe(1);

    await deliver(payload("₹10", "919999999999"));
    expect(thread().data.messages.filter(m => m.from === "supplier")).toHaveLength(1);

    const forged = await deliver(payload("₹1"), "wrong-secret");
    expect(forged.status).toBe(401);
    expect(thread().data.price).toBe(5400);
  });

  it("handles back-to-back messages in order", async () => {
    await startRequest();
    await Promise.all([deliver(payload("hello")), deliver(payload("₹54 per piece"))]);
    // "hello" asks for clarification, then ₹54 is read as the price: nothing dropped.
    expect(thread().data).toMatchObject({ rounds: 1, price: 5400 });
  });

  it("resends automatically once the supplier opens the 24-hour window", async () => {
    await run(auth.register as never, { orgName: "Demo Co", name: "Asha", email: "asha@demo.test",
      password: "correcthorse1", confirmPassword: "correcthorse1" });
    const added = await run(buying.addContact as never, { name: "Ravi Hardware", phone: "9845012345" });
    reject = { status: 400, code: 131047 };
    await run(buying.requestPrice as never, { id: crypto.randomUUID(), supplier: added.redirect!.split("supplier=")[1]!,
      channel: "whatsapp", material: "Steel screws", quantity: "500", mrp: "60", limit: "50" });
    expect(thread().data).toMatchObject({ phase: "failed" });
    expect(thread().data.error).toMatch(/24-hour WhatsApp window/);
    expect(sent).toHaveLength(0);

    await deliver(payload("hi"));
    expect(thread().data).toMatchObject({ phase: "quote" });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body).toMatch(/best all-inclusive price per piece/);
  });

  it("records delivery ticks without touching the negotiation", async () => {
    await startRequest();
    const id = thread().data.messages[0]!.id;
    await deliver({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: {
      metadata: { phone_number_id: "1000" }, statuses: [{ id, status: "read" }] } }] }] });
    expect(thread().data.messages[0]!.status).toBe("read");
    expect(thread().data.phase).toBe("quote");
  });

  it("verifies the webhook with Meta's challenge", async () => {
    const ok = await route.GET(new NextRequest("http://localhost/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=42"));
    expect(await ok.text()).toBe("42");
    const bad = await route.GET(new NextRequest("http://localhost/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=42"));
    expect(bad.status).toBe(403);
  });
});

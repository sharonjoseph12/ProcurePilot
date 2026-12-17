"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { actionError, type ActionState } from "@/lib/action-state";
import { requireUser, type SessionUser } from "@/lib/session";
import { getOrganization, getSuppliers } from "@/lib/queries";
import { gmailRead, gmailSession } from "@/lib/gmail";
import { warmModel } from "@/lib/ollama";
import { decide, maxAsks, receive, unitPrice, type Purchase } from "@/lib/buying";
import { dispatch, interpret, latestReply, messageKind, outgoing, wasMethod } from "@/lib/buying-mail";
import { purchases, savePurchase, type Thread } from "@/lib/buying-store";
import { getDb } from "@/lib/db";
import { suppliers } from "@/lib/db/schema";
import { writeAudit } from "@/lib/audit";

async function send(user: SessionUser, token: string, row: Thread, payment = false) {
  const p = row.data;
  // A clarification keeps the conversation in whichever stage it was in.
  if (p.ask) payment = false;
  // Fixed wording: generating one sentence with a second local model swapped
  // models in memory and added ~3s before every counteroffer.
  const text = outgoing(p, payment, null);
  const stage = payment || (p.ask && wasMethod(p)) ? "method" : "quote";
  let sent;
  try {
    sent = await dispatch(token, row.id, p, text);
  } catch {
    // A timeout can follow successful dispatch. Never retry automatically.
    return savePurchase(user, row, { ...p, phase: "failed" }, "send_unconfirmed");
  }
  return savePurchase(user, row, { ...p, ...sent, ask: false, phase: stage,
    messages: [...p.messages, { id: sent.lastSent, text, from: "agent", kind: messageKind(p, payment) }] }, p.ask ? "clarify" : "sent");
}

export async function addContact(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const name = String(form.get("name") ?? "").trim();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (user.role === "viewer" || name.length < 2 || name.length > 100 || !z.string().email().safeParse(email).success)
    return actionError("Enter a supplier name and valid email.");
  const id = randomUUID();
  const now = new Date().toISOString();
  const added = getDb().transaction(tx => {
    if (!tx.insert(suppliers).values({ id, orgId: user.orgId, name, email, createdAt: now, updatedAt: now })
      .onConflictDoNothing().run().changes) return false;
    writeAudit(tx, { orgId: user.orgId, userId: user.id, entityType: "supplier", entityId: id, action: "supplier.create" });
    return true;
  });
  if (!added) return actionError("This supplier name is already in use.");
  redirect("/app/requirements?supplier=" + id);
}

export async function requestPrice(_: ActionState, form: FormData): Promise<ActionState> {
  const session = await gmailSession();
  if (!session?.connected) return actionError("Connect Gmail to send the request.");
  const { user, connected } = session;
  const contact = getSuppliers(user.orgId).find(s => s.id === form.get("supplier"));
  const material = String(form.get("material") ?? "").trim();
  const mrp = unitPrice(String(form.get("mrp")));
  const limit = unitPrice(String(form.get("limit")));
  const quantity = Number(form.get("quantity"));
  const id = String(form.get("id"));
  if (!contact || !z.string().email().safeParse(contact.email).success || contact.email.toLowerCase() === connected.email.toLowerCase())
    return actionError("Choose a supplier with a valid email different from your mailbox.");
  if (!z.string().uuid().safeParse(id).success || !material || material.length > 120 || /[\r\n]/.test(material)
    || !mrp || !limit || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 500000)
    return actionError("Enter a material, 1–500,000 pieces and positive prices with up to two decimal places.");
  const data: Purchase = { supplier: contact.name, email: contact.email, material, quantity, mrp, limit,
    rounds: 0, messages: [], phase: "sending" };
  const row = savePurchase(user, { data, id, creator: user.id, orgId: user.orgId,
    mailbox: connected.email, updatedAt: "", revision: 0 }, data, "requested");
  if (row) await send(user, connected.token, row);
  revalidatePath("/app", "layout");
  redirect("/app/inbox");
}

export async function choosePurchase(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") return actionError("Buyer access required.");
  const row = purchases(user.orgId).find(r => r.id === form.get("id"));
  if (!row || row.revision !== Number(form.get("revision"))) return actionError("This offer changed. Refresh the inbox.");
  const action = String(form.get("action"));
  const org = getOrganization(user.orgId);
  if (!org) return actionError("Workspace unavailable.");
  const next = decide(row.data, action, user.role === "owner", org.approvalThresholdPaise);
  if (!next) return actionError("This action is unavailable. Check your limit and approval permissions.");
  const saved = savePurchase(user, row, next, action);
  if (!saved) return actionError("Already updated. Refresh the inbox.");
  if (next.phase === "approved") {
    const session = await gmailSession();
    if (session?.connected && row.creator === user.id && session.connected.email === row.mailbox) {
      const claimed = savePurchase(user, saved, { ...next, phase: "sending" }, "payment_request");
      if (claimed) await send(user, session.connected.token, claimed, true);
    }
  }
  revalidatePath("/app", "layout");
  return { ok: true };
}

// Cheap change check (one small Gmail call). The client polls this and only
// runs the full sync when the mailbox actually changed.
export async function mailboxVersion(): Promise<string | null> {
  const session = await gmailSession();
  if (!session?.connected) return null;
  // Load the reply reader now so the first supplier reply doesn't wait on it.
  void warmModel("documents");
  try {
    const profile = await gmailRead<{ historyId?: string }>(session.connected.token, "profile?fields=historyId");
    return profile.historyId ?? null;
  } catch { return null; }
}

export async function syncPurchases() {
  const started = Date.now();
  const session = await gmailSession();
  if (!session?.connected) return "Reconnect Gmail to resume supplier replies.";
  const { user, connected } = session;
  let changed = false;
  let failed = false;
  const timings: string[] = [];
  const mine = purchases(user.orgId).filter(row => row.creator === user.id && row.mailbox === connected.email);
  for (const row of mine.filter(r => r.data.phase === "approved")) {
    const claimed = savePurchase(user, row, { ...row.data, phase: "sending" }, "payment_request");
    if (claimed) await send(user, connected.token, claimed, true);
    changed = true;
  }
  // Fetch every waiting Gmail thread at once instead of one after another.
  const waiting = mine.filter(r => r.data.phase === "quote" || r.data.phase === "method");
  const fetchStart = Date.now();
  const replies = await Promise.all(waiting.map(row => latestReply(connected.token, row.data).catch(() => { failed = true; return undefined; })));
  timings.push(`gmail ${waiting.length} threads ${Date.now() - fetchStart}ms`);
  for (const [i, row] of waiting.entries()) {
    const p = row.data;
    const reply = replies[i];
    try {
      let next: Purchase;
      const modelStart = Date.now();
      if (reply) {
        next = receive({ ...p, replyTo: reply.replyTo }, reply.id, reply.text, await interpret(reply.text, p));
      } else {
        // A reply saved earlier but never acted on (e.g. read before the model
        // was available) is re-read instead of waiting forever.
        const last = p.messages.at(-1);
        if (last?.from !== "supplier" || (p.asks ?? 0) >= maxAsks) continue;
        const before = { ...p, messages: p.messages.slice(0, -1) };
        next = receive(before, last.id, last.text, await interpret(last.text, before));
        if (next.phase === p.phase) continue;
      }
      timings.push(`model ${Date.now() - modelStart}ms`);
      const saved = savePurchase(user, row, next, "reply");
      if (!saved) continue;
      changed = true;
      if (next.phase === "sending") {
        const sendStart = Date.now();
        await send(user, connected.token, saved);
        timings.push(`send ${Date.now() - sendStart}ms`);
      }
    } catch { failed = true; }
  }
  if (changed) revalidatePath("/app", "layout");
  if (process.env.NODE_ENV === "development") console.info(`[mail-sync] ${Date.now() - started}ms · ${timings.join(" · ")}`);
  return failed ? "Gmail check failed. Refresh to try again." : "";
}

"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { actionError, type ActionState } from "@/lib/action-state";
import { requireUser, type SessionUser } from "@/lib/session";
import { getOrganization, getSuppliers } from "@/lib/queries";
import { localQuestion } from "@/lib/local-negotiation";
import { gmailSession } from "@/lib/gmail";
import { decide, receive, unitPrice, type Purchase } from "@/lib/buying";
import { dispatch, interpret, latestReply, outgoing } from "@/lib/buying-mail";
import { purchases, savePurchase, type Thread } from "@/lib/buying-store";
import { getDb } from "@/lib/db";
import { suppliers } from "@/lib/db/schema";
import { writeAudit } from "@/lib/audit";

async function send(user: SessionUser, token: string, row: Thread, payment = false) {
  const p = row.data;
  const question = p.rounds === 1 && !payment ? await localQuestion("price") : null;
  const text = outgoing(p, payment, question);
  let sent;
  try {
    sent = await dispatch(token, row.id, p, text);
  } catch {
    // A timeout can follow successful dispatch. Never retry automatically.
    return savePurchase(user, row, { ...p, phase: "failed" }, "send_unconfirmed");
  }
  return savePurchase(user, row, { ...p, ...sent, phase: payment ? "method" : "quote",
    messages: [...p.messages, { id: sent.lastSent, text, from: "agent" }] }, "sent");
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

export async function syncPurchases() {
  const session = await gmailSession();
  if (!session?.connected) return "Reconnect Gmail to resume supplier replies.";
  const { user, connected } = session;
  let changed = false;
  let failed = false;
  for (const row of purchases(user.orgId)) {
    if (row.creator !== user.id || row.mailbox !== connected.email) continue;
    const p = row.data;
    if (p.phase === "approved") {
      const claimed = savePurchase(user, row, { ...p, phase: "sending" }, "payment_request");
      if (claimed) await send(user, connected.token, claimed, true);
      changed = true;
      continue;
    }
    if (p.phase !== "quote" && p.phase !== "method") continue;
    try {
      const reply = await latestReply(connected.token, p);
      if (!reply) continue;
      const next = receive({ ...p, replyTo: reply.replyTo }, reply.id, reply.text, await interpret(reply.text, p));
      const saved = savePurchase(user, row, next, "reply");
      if (!saved) continue;
      changed = true;
      if (next.phase === "sending") await send(user, connected.token, saved);
    } catch { failed = true; }
  }
  if (changed) revalidatePath("/app", "layout");
  return failed ? "Gmail check failed. Retrying automatically." : "";
}

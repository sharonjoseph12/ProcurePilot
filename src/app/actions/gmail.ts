"use server";

import { createHash, randomUUID } from "node:crypto";
import { eq, and } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { accessCookie, flowCookie, gmailRead, gmailSession, settings } from "@/lib/gmail";
import { mailSummary, mailText, type GmailMessage } from "@/lib/gmail-message";
import { writeAudit } from "@/lib/audit";
import { getDb } from "@/lib/db";
import { inboundMessages } from "@/lib/db/schema";
import { getSuppliers } from "@/lib/queries";
import { parseQuote } from "@/lib/quote-parser";
import { actionError, type ActionState } from "@/lib/action-state";

export async function disconnectGmail() {
  const session = await gmailSession();
  if (session) {
    session.clear(accessCookie);
    session.clear(flowCookie);
    writeAudit(getDb(), { orgId: session.user.orgId, userId: session.user.id,
      action: "gmail.disconnect", entityType: "user", entityId: session.user.id });
  }
  redirect(settings);
}

type Search = { error?: string; messages?: ReturnType<typeof mailSummary>[]; account?: string };
export async function searchGmail(_: Search, form: FormData): Promise<Search> {
  const session = await gmailSession();
  if (!session?.connected) return { error: "Reconnect Gmail and try again." };
  const { token, email } = session.connected;
  const term = String(form.get("keywords") ?? "").trim();
  if (!term || term.length > 250) return { error: "Enter a Gmail search of up to 250 characters." };
  try {
    const params = new URLSearchParams({ q: term, maxResults: "10", fields: "messages/id" });
    const result = await gmailRead<{ messages?: { id: string }[] }>(token, "messages?" + params);
    const messages = await Promise.all((result.messages ?? []).map(async ({ id }) => {
      const item = await gmailRead<GmailMessage>(token, "messages/" + encodeURIComponent(id) +
        "?format=metadata&metadataHeaders=From&metadataHeaders=Subject&fields=id,internalDate,payload(headers)");
      return mailSummary(item);
    }));
    return { messages, account: email };
  } catch { return { error: "Gmail search failed. Check your connection and reconnect if needed." }; }
}

async function selectedMail(form: FormData) {
  const session = await gmailSession();
  const id = String(form.get("id") ?? "");
  if (!session?.connected || session.connected.email !== form.get("account") || !/^[a-zA-Z0-9_-]{1,128}$/.test(id))
    return actionError("Account or message changed. Search again.");
  const { user, connected } = session;
  let message: GmailMessage;
  try {
    message = await gmailRead<GmailMessage>(connected.token, "messages/" + id + "?format=full&fields=id,internalDate,payload");
  } catch { return actionError("Could not read that message. Reconnect and search again."); }
  const { address, subject, received } = mailSummary(message);
  if (!address || message.id !== id) return actionError("Check the sender in Gmail before importing.");
  const body = mailText(message.payload);
  if (!body || body.length > 20000) return actionError("Use the quote form to paste a shorter plain-text excerpt. Attachments and HTML-only mail are excluded.");
  return { ok: true as const, user, connected, id, address, subject, received, body };
}

export async function previewGmail(account: string, id: string) {
  const form = new FormData();
  form.set("account", account);
  form.set("id", id);
  const result = await selectedMail(form);
  if (!result.ok) return { error: result.error };
  return { body: result.body, subject: result.subject };
}

export async function importGmail(_: ActionState, form: FormData): Promise<ActionState> {
  const result = await selectedMail(form);
  if (!result.ok) return result;
  const { user, connected, id, address, subject, received, body } = result;
  const matches = getSuppliers(user.orgId).filter(s => s.email.trim().toLowerCase() === address);
  const externalMessageId = "gmail:" + createHash("sha256").update(connected.email + ":" + id).digest("hex");
  const saved = getDb().transaction(tx => {
    const row = tx.insert(inboundMessages).values({
      id: randomUUID(), orgId: user.orgId, channel: "email", externalMessageId, senderAddress: address,
      supplierId: matches.length === 1 ? matches[0]!.id : null, subject: subject.slice(0, 500), body,
      status: "pending_review", receivedAt: received, parsedJson: JSON.stringify(parseQuote(body, 1)),
    }).onConflictDoNothing().returning({ id: inboundMessages.id }).get();
    if (!row) return tx.select({ id: inboundMessages.id }).from(inboundMessages).where(and(
      eq(inboundMessages.orgId, user.orgId), eq(inboundMessages.channel, "email"),
      eq(inboundMessages.externalMessageId, externalMessageId))).get();
    writeAudit(tx, { orgId: user.orgId, userId: user.id, action: "gmail.import",
      entityType: "inbound_message", entityId: row.id });
    return row;
  });
  if (!saved) return actionError("Unable to import this message.");
  revalidatePath("/app/inbox");
  redirect("/app/inbox?view=messages&reply=" + saved.id);
}

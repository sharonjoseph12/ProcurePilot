"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { outreach, outreachFollowUps, requirements, suppliers } from "@/lib/db/schema";
import { canRecordOutreachFollowUp, OUTREACH_TRANSITIONS } from "@/lib/outreach";
import { generateOutreachMessage } from "@/lib/quote-parser";
import { requireUser } from "@/lib/session";
import {
  outreachDraftSchema,
  outreachFollowUpSchema,
  outreachUpdateSchema,
  parseForm,
} from "@/lib/validation";
import { actionError, type ActionState } from "@/lib/action-state";
import { writeAudit } from "@/lib/audit";

export async function draftOutreach(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") return actionError("Viewers cannot record outreach.");

  const parsed = parseForm(outreachDraftSchema, formData);
  if (!parsed.ok) return parsed;

  const data = parsed.data;
  const db = getDb();
  const requirement = db
    .select()
    .from(requirements)
    .where(
      and(eq(requirements.orgId, user.orgId), eq(requirements.id, data.requirementId)),
    )
    .get();
  if (!requirement) return actionError("Requirement not found.");

  if (["closed", "cancelled"].includes(requirement.status)) {
    return actionError("Choose an open requirement to request quotations.");
  }
  const ids = [...new Set(formData.getAll("supplierId").map(String))];
  if (!ids.length || ids.length > 25) return actionError("Choose 1 to 25 suppliers.");

  const error = db.transaction((tx) => {
    const selected = tx.select().from(suppliers)
      .where(and(eq(suppliers.orgId, user.orgId), inArray(suppliers.id, ids))).all();
    if (selected.length !== ids.length) return "Supplier not found. Check your selection.";
    const existing = tx.select().from(outreach).where(and(
      eq(outreach.orgId, user.orgId), eq(outreach.requirementId, requirement.id),
      inArray(outreach.supplierId, ids),
    )).all();
    if (existing.length && (ids.length > 1 || existing[0]?.status !== "drafted")) {
      return "A selected supplier already has a thread. Refresh and review the existing drafts.";
    }

    for (const supplier of selected) {
      const message = generateOutreachMessage({
        orgName: user.orgName, buyerName: user.name, supplierName: supplier.name,
        channel: data.channel, requirement,
      });
      const id = existing[0]?.id ?? randomUUID();
      if (existing[0]) {
        tx.update(outreach).set({ channel: data.channel, message })
          .where(and(eq(outreach.orgId, user.orgId), eq(outreach.id, id))).run();
      } else {
        tx.insert(outreach).values({
          id, orgId: user.orgId, requirementId: requirement.id,
          supplierId: supplier.id, channel: data.channel, message,
          status: "drafted", createdAt: new Date().toISOString(),
        }).run();
      }
      writeAudit(tx, {
        orgId: user.orgId, userId: user.id,
        action: existing[0] ? "outreach.redraft" : "outreach.create",
        entityType: "outreach", entityId: id,
        detail: { requirementId: requirement.id, supplierId: supplier.id, channel: data.channel },
      });
    }
  });
  if (error) return actionError(error);
  revalidatePath("/app/inbox");
  revalidatePath(`/app/requirements/${data.requirementId}`);
  if (ids.length > 1) redirect(`/app/inbox?view=conversations&requirement=${requirement.id}`);
  redirect(`/app/requirements/${data.requirementId}`);
}

export async function updateOutreach(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") return actionError("Viewers cannot update outreach.");

  const parsed = parseForm(outreachUpdateSchema, formData);
  if (!parsed.ok) return parsed;

  const db = getDb();
  const existing = db
    .select()
    .from(outreach)
    .where(and(eq(outreach.orgId, user.orgId), eq(outreach.id, parsed.data.id)))
    .get();
  if (!existing) return actionError("Outreach record not found.");
  if (!OUTREACH_TRANSITIONS[existing.status].includes(parsed.data.status)) {
    return actionError(
      `Cannot move outreach from ${existing.status.replace("_", " ")} to ${parsed.data.status.replace("_", " ")}.`,
    );
  }

  const now = new Date().toISOString();
  const message = existing.status === "drafted" ? parsed.data.message : existing.message;

  db.transaction((tx) => {
    tx.update(outreach)
      .set({
        message,
        status: parsed.data.status,
        sentAt:
          parsed.data.status === "sent" && !existing.sentAt ? now : existing.sentAt,
        respondedAt:
          parsed.data.status === "responded" && !existing.respondedAt
            ? now
            : existing.respondedAt,
      })
      .where(and(eq(outreach.orgId, user.orgId), eq(outreach.id, parsed.data.id)))
      .run();
    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "outreach.status",
      entityType: "outreach",
      entityId: parsed.data.id,
      detail: { from: existing.status, to: parsed.data.status },
    });
  });

  revalidatePath(`/app/requirements/${existing.requirementId}`);
  revalidatePath(`/app/suppliers/${existing.supplierId}`);
  redirect(`/app/requirements/${existing.requirementId}`);
}


export async function recordOutreachFollowUp(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") return actionError("Viewers cannot record follow-ups.");

  const parsed = parseForm(outreachFollowUpSchema, formData);
  if (!parsed.ok) return parsed;
  const { outreachId, submissionId, channel, notes } = parsed.data;

  const result = getDb().transaction((tx) => {
    const thread = tx
      .select({
        status: outreach.status,
        requirementId: requirements.id,
        requirementStatus: requirements.status,
      })
      .from(outreach)
      .innerJoin(requirements, and(
        eq(requirements.id, outreach.requirementId),
        eq(requirements.orgId, user.orgId),
      ))
      .where(and(eq(outreach.orgId, user.orgId), eq(outreach.id, outreachId)))
      .get();
    if (!thread) return { error: "Outreach record not found." };

    const existing = tx.select({ id: outreachFollowUps.id })
      .from(outreachFollowUps)
      .where(and(
        eq(outreachFollowUps.orgId, user.orgId),
        eq(outreachFollowUps.outreachId, outreachId),
        eq(outreachFollowUps.id, submissionId),
      ))
      .get();
    if (existing) return { requirementId: thread.requirementId };

    if (!canRecordOutreachFollowUp(thread.status, thread.requirementStatus)) {
      return { error: "Open an unanswered outreach thread to record a follow-up." };
    }

    const insert = tx.insert(outreachFollowUps)
      .values({
        id: submissionId,
        orgId: user.orgId,
        outreachId,
        channel,
        notes,
        recordedBy: user.id,
        createdAt: new Date().toISOString(),
      })
      .onConflictDoNothing({ target: outreachFollowUps.id })
      .run();
    if (insert.changes === 0) return { error: "Refresh the thread and try again." };

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "outreach.follow_up_recorded",
      entityType: "outreach",
      entityId: outreachId,
      detail: { followUpId: submissionId, channel },
    });
    return { requirementId: thread.requirementId };
  }, { behavior: "immediate" });
  if (result.error !== undefined) return actionError(result.error);

  const url = `/app/requirements/${result.requirementId}`;
  revalidatePath(url);
  redirect(`${url}?outreach=${encodeURIComponent(outreachId)}#supplier-outreach`);
}

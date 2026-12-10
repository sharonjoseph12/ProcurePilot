"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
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

  const supplier = db
    .select()
    .from(suppliers)
    .where(and(eq(suppliers.orgId, user.orgId), eq(suppliers.id, data.supplierId)))
    .get();
  if (!supplier) return actionError("Supplier not found.", { supplierId: "Choose a supplier." });

  const message = generateOutreachMessage({
    orgName: user.orgName,
    buyerName: user.name,
    supplierName: supplier.name,
    channel: data.channel,
    requirement: {
      productName: requirement.productName,
      specs: requirement.specs,
      quantity: requirement.quantity,
      unit: requirement.unit,
      deliveryBy: requirement.deliveryBy,
      deliveryLocation: requirement.deliveryLocation,
      qualityNotes: requirement.qualityNotes,
    },
  });

  const existing = db
    .select()
    .from(outreach)
    .where(
      and(
        eq(outreach.orgId, user.orgId),
        eq(outreach.requirementId, data.requirementId),
        eq(outreach.supplierId, data.supplierId),
      ),
    )
    .get();

  if (existing && existing.status !== "drafted") {
    return actionError(
      "This supplier has already been contacted for this requirement. Update the existing thread.",
    );
  }

  const now = new Date().toISOString();
  if (existing) {
    db.transaction((tx) => {
      tx.update(outreach)
        .set({ channel: data.channel, message })
        .where(and(eq(outreach.orgId, user.orgId), eq(outreach.id, existing.id)))
        .run();
      writeAudit(tx, {
        orgId: user.orgId,
        userId: user.id,
        action: "outreach.redraft",
        entityType: "outreach",
        entityId: existing.id,
        detail: {
          requirementId: data.requirementId,
          supplierId: data.supplierId,
          channel: data.channel,
        },
      });
    });
  } else {
    const id = randomUUID();
    db.transaction((tx) => {
      tx.insert(outreach)
        .values({
          id,
          orgId: user.orgId,
          requirementId: data.requirementId,
          supplierId: data.supplierId,
          channel: data.channel,
          message,
          status: "drafted",
          createdAt: now,
        })
        .run();
      writeAudit(tx, {
        orgId: user.orgId,
        userId: user.id,
        action: "outreach.create",
        entityType: "outreach",
        entityId: id,
        detail: {
          requirementId: data.requirementId,
          supplierId: data.supplierId,
          channel: data.channel,
        },
      });
    });
  }

  revalidatePath(`/app/requirements/${data.requirementId}`);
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

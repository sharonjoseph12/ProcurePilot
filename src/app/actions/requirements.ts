"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { negotiations, purchaseOrders, requirements } from "@/lib/db/schema";
import { normalizeProductKey } from "@/lib/money";
import { requireUser } from "@/lib/session";
import {
  parseForm,
  requirementSchema,
  requirementStatusSchema,
} from "@/lib/validation";
import { actionError, type ActionState } from "@/lib/action-state";
import { writeAudit } from "@/lib/audit";
import { canTransition } from "@/lib/status";

export async function createRequirement(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") return actionError("Viewers cannot create requirements.");

  const parsed = parseForm(requirementSchema, formData);
  if (!parsed.ok) return parsed;

  const data = parsed.data;
  const id = randomUUID();
  const now = new Date().toISOString();

  getDb().transaction((tx) => {
    tx.insert(requirements)
      .values({
        id,
        orgId: user.orgId,
        createdBy: user.id,
        title: data.title,
        rawText: data.rawText,
        productName: data.productName,
        productKey: normalizeProductKey(data.productName),
        specs: data.specs,
        quantity: data.quantity,
        unit: data.unit,
        targetUnitPaise: data.targetUnitPrice,
        maxUnitPaise: data.maxUnitPrice,
        deliveryBy: data.deliveryBy,
        deliveryLocation: data.deliveryLocation,
        qualityNotes: data.qualityNotes,
        status: "sourcing",
        createdAt: now,
        updatedAt: now,
      })
      .run();
    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "requirement.create",
      entityType: "requirement",
      entityId: id,
      detail: { productName: data.productName, quantity: data.quantity, unit: data.unit },
    });
  });

  revalidatePath("/app");
  revalidatePath("/app/requirements");
  redirect(`/app/requirements/${id}`);
}

export async function updateRequirement(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") return actionError("Viewers cannot edit requirements.");

  const parsed = parseForm(
    requirementSchema.extend({ id: z.string().min(1) }),
    formData,
  );
  if (!parsed.ok) return parsed;

  const { id, ...data } = parsed.data;
  const existing = getDb()
    .select()
    .from(requirements)
    .where(and(eq(requirements.orgId, user.orgId), eq(requirements.id, id)))
    .get();
  if (!existing) return actionError("Requirement not found.");

  const quantityChanged =
    data.quantity !== existing.quantity ||
    data.unit !== existing.unit ||
    normalizeProductKey(data.productName) !== existing.productKey;
  if (quantityChanged) {
    const locked = getDb()
      .select({ id: purchaseOrders.id })
      .from(purchaseOrders)
      .where(
        and(
          eq(purchaseOrders.orgId, user.orgId),
          eq(purchaseOrders.requirementId, id),
        ),
      )
      .get();
    const agreed = getDb()
      .select({ id: negotiations.id })
      .from(negotiations)
      .where(
        and(
          eq(negotiations.orgId, user.orgId),
          eq(negotiations.requirementId, id),
          eq(negotiations.status, "agreed"),
        ),
      )
      .get();
    if (locked || agreed) {
      return actionError(
        "Quantity, unit, and product are locked once a negotiation is agreed or a purchase order exists.",
      );
    }
  }

  getDb().transaction((tx) => {
    tx.update(requirements)
      .set({
        title: data.title,
        rawText: data.rawText,
        productName: data.productName,
        productKey: normalizeProductKey(data.productName),
        specs: data.specs,
        quantity: data.quantity,
        unit: data.unit,
        targetUnitPaise: data.targetUnitPrice,
        maxUnitPaise: data.maxUnitPrice,
        deliveryBy: data.deliveryBy,
        deliveryLocation: data.deliveryLocation,
        qualityNotes: data.qualityNotes,
        updatedAt: new Date().toISOString(),
      })
      .where(and(eq(requirements.orgId, user.orgId), eq(requirements.id, id)))
      .run();
    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "requirement.update",
      entityType: "requirement",
      entityId: id,
      detail: { productName: data.productName, quantity: data.quantity, unit: data.unit },
    });
  });

  revalidatePath("/app/requirements");
  revalidatePath(`/app/requirements/${id}`);
  redirect(`/app/requirements/${id}`);
}

export async function setRequirementStatus(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") return actionError("Viewers cannot change status.");

  const parsed = parseForm(requirementStatusSchema, formData);
  if (!parsed.ok) return parsed;

  const existing = getDb()
    .select()
    .from(requirements)
    .where(
      and(eq(requirements.orgId, user.orgId), eq(requirements.id, parsed.data.id)),
    )
    .get();
  if (!existing) return actionError("Requirement not found.");
  if (parsed.data.status === "approved") {
    return actionError(
      "Approve a supplier quote or negotiated agreement instead of setting approved manually.",
    );
  }
  if (!canTransition(existing.status, parsed.data.status)) {
    return actionError(
      `Cannot move a ${existing.status} requirement to ${parsed.data.status}.`,
    );
  }

  getDb().transaction((tx) => {
    tx.update(requirements)
      .set({ status: parsed.data.status, updatedAt: new Date().toISOString() })
      .where(
        and(eq(requirements.orgId, user.orgId), eq(requirements.id, parsed.data.id)),
      )
      .run();
    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "requirement.status",
      entityType: "requirement",
      entityId: parsed.data.id,
      detail: { from: existing.status, to: parsed.data.status },
    });
  });

  revalidatePath("/app");
  revalidatePath("/app/requirements");
  revalidatePath(`/app/requirements/${parsed.data.id}`);
  redirect(`/app/requirements/${parsed.data.id}`);
}

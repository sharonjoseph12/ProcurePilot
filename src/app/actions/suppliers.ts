"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { suppliers } from "@/lib/db/schema";
import { requireUser } from "@/lib/session";
import { parseForm, supplierSchema } from "@/lib/validation";
import { actionError, type ActionState } from "@/lib/action-state";
import { writeAudit } from "@/lib/audit";
import { waNumber } from "@/lib/whatsapp";

function normalizeCategories(value: string): string {
  return [...new Set(value.split(",").map((part) => part.trim()).filter(Boolean))]
    .join(", ")
    .slice(0, 240);
}

function duplicateName(orgId: string, name: string, excludeId?: string) {
  return getDb()
    .select({ id: suppliers.id })
    .from(suppliers)
    .where(
      and(
        eq(suppliers.orgId, orgId),
        sql`lower(${suppliers.name}) = lower(${name})`,
        excludeId ? ne(suppliers.id, excludeId) : undefined,
      ),
    )
    .get();
}

export async function createSupplier(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") return actionError("Viewers cannot add suppliers.");

  const parsed = parseForm(supplierSchema, formData);
  if (!parsed.ok) return parsed;
  if (duplicateName(user.orgId, parsed.data.name)) {
    return actionError("A supplier with this name already exists.", {
      name: "This supplier already exists.",
    });
  }

  const id = randomUUID();
  const now = new Date().toISOString();
  getDb().transaction((tx) => {
    tx.insert(suppliers)
      .values({
        id,
        orgId: user.orgId,
        name: parsed.data.name,
        contactName: parsed.data.contactName,
        phone: parsed.data.phone,
        email: parsed.data.email,
        city: parsed.data.city,
        state: parsed.data.state,
        categories: normalizeCategories(parsed.data.categories),
        gstin: parsed.data.gstin,
        verification: parsed.data.verification,
        notes: parsed.data.notes,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "supplier.create",
      entityType: "supplier",
      entityId: id,
      detail: { name: parsed.data.name },
    });
  });

  revalidatePath("/app/suppliers");
  redirect(`/app/suppliers/${id}`);
}

export async function updateSupplier(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") return actionError("Viewers cannot edit suppliers.");

  const parsed = parseForm(supplierSchema.extend({ id: z.string().min(1) }), formData);
  if (!parsed.ok) return parsed;

  const { id, ...data } = parsed.data;
  const existing = getDb()
    .select({ id: suppliers.id })
    .from(suppliers)
    .where(and(eq(suppliers.orgId, user.orgId), eq(suppliers.id, id)))
    .get();
  if (!existing) return actionError("Supplier not found.");
  if (duplicateName(user.orgId, data.name, id)) {
    return actionError("A supplier with this name already exists.", {
      name: "This supplier already exists.",
    });
  }

  const phone = data.phone ? waNumber(data.phone) : "";
  if (data.phone && !phone) return actionError("Enter a WhatsApp number with country code, e.g. +91 98450 12345.", { phone: "Invalid number" });
  if (!data.email && !phone) return actionError("Add an email, a WhatsApp number, or both.");

  getDb().transaction((tx) => {
    tx.update(suppliers)
      .set({
        name: data.name,
        email: data.email,
        phone,
        updatedAt: new Date().toISOString(),
      })
      .where(and(eq(suppliers.orgId, user.orgId), eq(suppliers.id, id)))
      .run();
    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "supplier.update",
      entityType: "supplier",
      entityId: id,
      detail: { name: data.name },
    });
  });

  revalidatePath("/app/suppliers");
  revalidatePath(`/app/suppliers/${id}`);
  redirect(`/app/suppliers/${id}`);
}

"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { quotes, requirements, suppliers } from "@/lib/db/schema";
import { computeLandedCost } from "@/lib/money";
import { requireUser } from "@/lib/session";
import { parseForm, quoteSchema } from "@/lib/validation";
import { actionError, type ActionState } from "@/lib/action-state";
import { writeAudit } from "@/lib/audit";

export async function createQuote(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") return actionError("Viewers cannot record quotes.");

  const parsed = parseForm(quoteSchema, formData);
  if (!parsed.ok) return parsed;

  const data = parsed.data;
  if (data.gstRate > 2800) {
    return actionError("GST rate must be between 0 and 28 percent.", {
      gstRate: "Use a rate between 0 and 28%.",
    });
  }

  const db = getDb();
  const requirement = db
    .select()
    .from(requirements)
    .where(
      and(
        eq(requirements.orgId, user.orgId),
        eq(requirements.id, data.requirementId),
      ),
    )
    .get();
  if (!requirement) return actionError("Requirement not found.");

  const supplier = db
    .select({ id: suppliers.id })
    .from(suppliers)
    .where(and(eq(suppliers.orgId, user.orgId), eq(suppliers.id, data.supplierId)))
    .get();
  if (!supplier) return actionError("Supplier not found.", { supplierId: "Choose a supplier." });

  let landed: ReturnType<typeof computeLandedCost>;
  try {
    landed = computeLandedCost({
      unitPricePaise: data.unitPrice,
      quantity: requirement.quantity,
      gstRateBp: data.gstRate,
      gstIncluded: data.gstIncluded,
      transportPaise: data.transport ?? 0,
      packagingPaise: data.packaging ?? 0,
      otherPaise: data.other ?? 0,
    });
  } catch (error) {
    return actionError(
      error instanceof Error ? error.message : "Could not calculate the landed cost.",
    );
  }

  const id = randomUUID();
  const now = new Date().toISOString();

  db.transaction((tx) => {
    tx.insert(quotes)
      .values({
        id,
        orgId: user.orgId,
        requirementId: data.requirementId,
        supplierId: data.supplierId,
        rawText: data.rawText,
        unitPricePaise: data.unitPrice,
        gstRateBp: data.gstRate,
        gstIncluded: data.gstIncluded,
        transportPaise: data.transport ?? 0,
        packagingPaise: data.packaging ?? 0,
        otherPaise: data.other ?? 0,
        gstPaise: landed.gstPaise,
        landedTotalPaise: landed.landedTotalPaise,
        landedUnitPaise: landed.landedUnitPaise,
        deliveryDays: data.deliveryDays,
        paymentTerms: data.paymentTerms,
        moq: data.moq,
        validity: data.validity,
        specsNote: data.specsNote,
        createdBy: user.id,
        createdAt: now,
      })
      .run();

    if (requirement.status === "sourcing") {
      tx.update(requirements)
        .set({ status: "quoted", updatedAt: now })
        .where(eq(requirements.id, data.requirementId))
        .run();
    }

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "quote.create",
      entityType: "quote",
      entityId: id,
      detail: {
        requirementId: data.requirementId,
        supplierId: data.supplierId,
        landedTotalPaise: landed.landedTotalPaise,
        landedUnitPaise: landed.landedUnitPaise,
      },
    });
  });

  revalidatePath("/app");
  revalidatePath("/app/requirements");
  revalidatePath(`/app/requirements/${data.requirementId}`);
  redirect(`/app/requirements/${data.requirementId}`);
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { actionError, type ActionState } from "@/lib/action-state";
import { getDb } from "@/lib/db";
import { documentUploads, requirements, suppliers } from "@/lib/db/schema";
import { computeLandedCost } from "@/lib/money";
import { checkRequirementAcceptsQuotes, insertQuoteRecord } from "@/lib/quote-write";
import { requireUser } from "@/lib/session";
import { parseForm, quoteSchema } from "@/lib/validation";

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
  const reqError = checkRequirementAcceptsQuotes(requirement);
  if (reqError || !requirement) return actionError(reqError ?? "Requirement not found.");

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

  const docId = String(formData.get("documentId") ?? "").trim();

  const recorded = db.transaction((tx) => {
    if (docId) {
      const doc = tx.select({ supplier: documentUploads.supplierId, linked: documentUploads.linkedEntityId,
        status: documentUploads.status }).from(documentUploads).where(and(
          eq(documentUploads.orgId, user.orgId), eq(documentUploads.id, docId),
          eq(documentUploads.requirementId, requirement.id), eq(documentUploads.kind, "quote"),
        )).get();
      if (!doc || doc.linked || doc.status === "confirmed" || (doc.supplier && doc.supplier !== supplier.id)) return false;
    }
    insertQuoteRecord(tx, {
      orgId: user.orgId,
      userId: user.id,
      requirement,
      supplierId: data.supplierId,
      rawText: data.rawText,
      unitPricePaise: data.unitPrice,
      gstRateBp: data.gstRate,
      gstIncluded: data.gstIncluded,
      transportPaise: data.transport ?? 0,
      packagingPaise: data.packaging ?? 0,
      otherPaise: data.other ?? 0,
      landed,
      deliveryDays: data.deliveryDays,
      paymentTerms: data.paymentTerms,
      moq: data.moq,
      validity: data.validity,
      specsNote: data.specsNote,
      documentId: docId || null,
      auditAction: "quote.create",
    });
    return true;
  });
  if (!recorded) return actionError("The attachment is unavailable, already used or belongs to a different quote. Review the file before saving.");

  revalidatePath("/app");
  revalidatePath("/app/requirements");
  revalidatePath(`/app/requirements/${data.requirementId}`);
  revalidatePath("/app/inbox");
  redirect(`/app/requirements/${data.requirementId}`);
}

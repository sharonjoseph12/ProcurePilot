import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { writeAudit } from "./audit";
import type { Db } from "./db";
import { documentUploads, quotes, requirements, type Requirement } from "./db/schema";
import type { LandedCost } from "./money";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export function checkRequirementAcceptsQuotes(
  requirement: Requirement | undefined,
): string | null {
  if (!requirement) return "Requirement not found.";
  if (requirement.status === "closed" || requirement.status === "cancelled") {
    return `Cannot record quotes on a ${requirement.status} requirement.`;
  }
  return null;
}

export function insertQuoteRecord(
  tx: Tx,
  input: {
    orgId: string;
    userId: string;
    requirement: Requirement;
    supplierId: string;
    rawText: string;
    unitPricePaise: number;
    gstRateBp: number;
    gstIncluded: boolean;
    transportPaise: number;
    packagingPaise: number;
    otherPaise: number;
    landed: LandedCost;
    deliveryDays: number | null;
    paymentTerms: string;
    moq: number | null;
    validity: string | null;
    specsNote: string;
    documentId?: string | null;
    auditAction: "quote.create" | "inbound.confirm_quote";
    auditExtra?: Record<string, unknown>;
    now?: string;
  },
): string {
  const quoteId = randomUUID();
  const now = input.now ?? new Date().toISOString();

  tx.insert(quotes)
    .values({
      id: quoteId,
      orgId: input.orgId,
      requirementId: input.requirement.id,
      supplierId: input.supplierId,
      rawText: input.rawText,
      unitPricePaise: input.unitPricePaise,
      gstRateBp: input.gstRateBp,
      gstIncluded: input.gstIncluded,
      transportPaise: input.transportPaise,
      packagingPaise: input.packagingPaise,
      otherPaise: input.otherPaise,
      gstPaise: input.landed.gstPaise,
      landedTotalPaise: input.landed.landedTotalPaise,
      landedUnitPaise: input.landed.landedUnitPaise,
      deliveryDays: input.deliveryDays,
      paymentTerms: input.paymentTerms,
      moq: input.moq,
      validity: input.validity,
      specsNote: input.specsNote,
      createdBy: input.userId,
      createdAt: now,
    })
    .run();

  if (input.requirement.status === "sourcing") {
    tx.update(requirements)
      .set({ status: "quoted", updatedAt: now })
      .where(
        and(
          eq(requirements.orgId, input.orgId),
          eq(requirements.id, input.requirement.id),
          eq(requirements.status, "sourcing"),
        ),
      )
      .run();
  }

  if (input.documentId) {
    tx.update(documentUploads)
      .set({
        status: "confirmed",
        linkedEntityType: "quote",
        linkedEntityId: quoteId,
        requirementId: input.requirement.id,
        supplierId: input.supplierId,
        updatedAt: now,
      })
      .where(
        and(
          eq(documentUploads.orgId, input.orgId),
          eq(documentUploads.id, input.documentId),
        ),
      )
      .run();
  }

  writeAudit(tx, {
    orgId: input.orgId,
    userId: input.userId,
    action: input.auditAction,
    entityType: "quote",
    entityId: quoteId,
    detail: {
      requirementId: input.requirement.id,
      supplierId: input.supplierId,
      landedTotalPaise: input.landed.landedTotalPaise,
      landedUnitPaise: input.landed.landedUnitPaise,
      ...(input.auditExtra ?? {}),
    },
  });

  return quoteId;
}

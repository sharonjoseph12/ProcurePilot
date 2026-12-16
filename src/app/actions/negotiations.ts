"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, ne, sql } from "drizzle-orm";
import { actionError, type ActionState } from "@/lib/action-state";
import { writeAudit } from "@/lib/audit";
import { computeBenchmark } from "@/lib/benchmark";
import { localQuestion } from "@/lib/local-negotiation";
import { getDb } from "@/lib/db";
import {
  inboundMessages,
  negotiationRounds,
  negotiations,
  organizations,
  quotes,
  requirements,
  suppliers,
  users,
} from "@/lib/db/schema";
import { formatINR, todayIST } from "@/lib/format";
import { agreementReview } from "@/lib/agreement-review";
import { offerBlocker } from "@/lib/offer-review";
import { computeLandedCost } from "@/lib/money";
import {
  buildSupplierNegotiationProfile,
  deriveStrategy,
  evaluatePolicy,
  parseCreditDays,
} from "@/lib/negotiation";
import { recordNotification } from "@/lib/notifications";
import {
  getBenchmarkObservations,
  getSupplierMetrics,
  getSupplierNegotiationHistory,
} from "@/lib/queries";
import { requireUser } from "@/lib/session";
import {
  closeNegotiationSchema,
  negotiationRoundSchema,
  parseForm,
  reopenNegotiationSchema,
  startNegotiationSchema,
  submitAgreementSchema,
  updateStrategySchema,
} from "@/lib/validation";

function revalidateNegotiationPaths(
  requirementId: string,
  supplierId: string,
  negotiationId?: string,
) {
  revalidatePath("/app");
  revalidatePath("/app/negotiations");
  if (negotiationId) revalidatePath(`/app/negotiations/${negotiationId}`);
  revalidatePath("/app/requirements");
  revalidatePath(`/app/requirements/${requirementId}`);
  revalidatePath(`/app/suppliers/${supplierId}`);
  revalidatePath("/app/inbox");
}

export async function startNegotiation(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") return actionError("Viewers cannot start negotiations.");

  const parsed = parseForm(startNegotiationSchema, formData);
  if (!parsed.ok) return parsed;

  const db = getDb();
  const quote = db
    .select()
    .from(quotes)
    .where(and(eq(quotes.orgId, user.orgId), eq(quotes.id, parsed.data.quoteId)))
    .get();
  if (!quote) return actionError("Quote not found.");

  const existing = db
    .select()
    .from(negotiations)
    .where(and(eq(negotiations.orgId, user.orgId), eq(negotiations.quoteId, quote.id)))
    .get();
  if (existing) {
    redirect(`/app/negotiations/${existing.id}`);
  }

  const requirement = db
    .select()
    .from(requirements)
    .where(
      and(eq(requirements.orgId, user.orgId), eq(requirements.id, quote.requirementId)),
    )
    .get();
  if (!requirement) return actionError("Requirement not found.");
  if (
    requirement.status === "approved" ||
    requirement.status === "closed" ||
    requirement.status === "cancelled"
  ) {
    return actionError(
      `Cannot start negotiation on a ${requirement.status} requirement.`,
    );
  }

  const supplier = db
    .select({ id: suppliers.id })
    .from(suppliers)
    .where(and(eq(suppliers.orgId, user.orgId), eq(suppliers.id, quote.supplierId)))
    .get();
  if (!supplier) return actionError("Supplier not found.");

  const { pastRecords } = getSupplierNegotiationHistory(user.orgId, quote.supplierId);
  const metrics = getSupplierMetrics(user.orgId, quote.supplierId);
  const profile = buildSupplierNegotiationProfile(pastRecords, metrics.quoteCount);
  const benchmark = computeBenchmark(
    getBenchmarkObservations(user.orgId, requirement.productKey, requirement.unit),
  );
  const creditDays = parseCreditDays(quote.paymentTerms);
  const strategy = deriveStrategy({
    quote: {
      unitPricePaise: quote.unitPricePaise,
      gstRateBp: quote.gstRateBp,
      gstIncluded: quote.gstIncluded,
      transportPaise: quote.transportPaise,
      packagingPaise: quote.packagingPaise,
      otherPaise: quote.otherPaise,
      landedTotalPaise: quote.landedTotalPaise,
      landedUnitPaise: quote.landedUnitPaise,
      deliveryDays: quote.deliveryDays,
      paymentTerms: quote.paymentTerms,
      creditDays,
      moq: quote.moq,
    },
    quantity: requirement.quantity,
    unit: requirement.unit,
    requirementTargetUnitPaise: requirement.targetUnitPaise,
    requirementMaxUnitPaise: requirement.maxUnitPaise,
    benchmark,
    profile,
  });

  const targetUnitPaise = parsed.data.targetUnitPrice ?? strategy.targetUnitPaise;
  const maxUnitPaise = parsed.data.maxUnitPrice ?? strategy.maxUnitPaise;
  const openingUnitPaise = parsed.data.openingUnitPrice ?? strategy.openingUnitPaise;

  if (maxUnitPaise !== null && targetUnitPaise > maxUnitPaise) {
    return actionError("Target unit price cannot exceed the walk-away limit.");
  }

  const id = randomUUID();
  const now = new Date().toISOString();

  db.transaction((tx) => {
    tx.insert(negotiations)
      .values({
        id,
        orgId: user.orgId,
        requirementId: requirement.id,
        quoteId: quote.id,
        supplierId: quote.supplierId,
        status: "active",
        targetUnitPaise,
        maxUnitPaise,
        openingUnitPaise,
        currentActor: "supplier",
        currentUnitPricePaise: quote.unitPricePaise,
        currentGstRateBp: quote.gstRateBp,
        currentGstIncluded: quote.gstIncluded,
        currentTransportPaise: quote.transportPaise,
        currentPackagingPaise: quote.packagingPaise,
        currentOtherPaise: quote.otherPaise,
        currentGstPaise: quote.gstPaise,
        currentLandedTotalPaise: quote.landedTotalPaise,
        currentLandedUnitPaise: quote.landedUnitPaise,
        currentDeliveryDays: quote.deliveryDays,
        currentPaymentTerms: quote.paymentTerms,
        currentCreditDays: creditDays,
        currentMoq: quote.moq,
        roundCount: 0,
        createdBy: user.id,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    if (requirement.status === "sourcing" || requirement.status === "quoted") {
      tx.update(requirements)
        .set({ status: "negotiating", updatedAt: now })
        .where(eq(requirements.id, requirement.id))
        .run();
    }

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "negotiation.start",
      entityType: "negotiation",
      entityId: id,
      detail: {
        requirementId: requirement.id,
        quoteId: quote.id,
        supplierId: quote.supplierId,
        targetUnitPaise,
        maxUnitPaise,
        openingUnitPaise,
      },
    });
  });

  revalidateNegotiationPaths(requirement.id, quote.supplierId, id);
  redirect(`/app/negotiations/${id}`);
}

export async function updateNegotiationStrategy(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") return actionError("Viewers cannot edit strategy bounds.");

  const parsed = parseForm(updateStrategySchema, formData);
  if (!parsed.ok) return parsed;

  const { negotiationId, targetUnitPrice, maxUnitPrice, openingUnitPrice } = parsed.data;
  if (maxUnitPrice !== null && targetUnitPrice > maxUnitPrice) {
    return actionError("Target price cannot exceed the walk-away limit.", {
      targetUnitPrice: "Keep target at or below walk-away limit.",
    });
  }

  const db = getDb();
  const negotiation = db
    .select()
    .from(negotiations)
    .where(and(eq(negotiations.orgId, user.orgId), eq(negotiations.id, negotiationId)))
    .get();
  if (!negotiation) return actionError("Negotiation not found.");
  if (negotiation.status === "agreed") {
    return actionError("Agreed negotiations are locked.");
  }

  const now = new Date().toISOString();
  db.transaction((tx) => {
    tx.update(negotiations)
      .set({
        targetUnitPaise: targetUnitPrice,
        maxUnitPaise: maxUnitPrice,
        openingUnitPaise: openingUnitPrice,
        updatedAt: now,
      })
      .where(and(eq(negotiations.orgId, user.orgId), eq(negotiations.id, negotiationId)))
      .run();

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "negotiation.strategy",
      entityType: "negotiation",
      entityId: negotiationId,
      detail: {
        targetUnitPaise: targetUnitPrice,
        maxUnitPaise: maxUnitPrice,
        openingUnitPaise: openingUnitPrice,
      },
    });
  });

  revalidateNegotiationPaths(negotiation.requirementId, negotiation.supplierId, negotiationId);
  redirect(`/app/negotiations/${negotiationId}`);
}

export async function recordNegotiationRound(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") return actionError("Viewers cannot record negotiation rounds.");

  const parsed = parseForm(negotiationRoundSchema, formData);
  if (!parsed.ok) return parsed;

  const inboundId = formData.get("inboundId");
  if (inboundId !== null && (typeof inboundId !== "string" || !inboundId ||
      parsed.data.actor !== "supplier" || parsed.data.kind !== "supplier_offer" ||
      formData.get("reviewedReply") !== "yes")) {
    return actionError("Check the source and confirm the supplier’s revised terms.");
  }
  const data = parsed.data;
  if ((data.kind === "supplier_offer" && data.actor !== "supplier") ||
      (data.kind === "counteroffer" && data.actor !== "buyer")) {
    return actionError("Choose a round type that matches the party.");
  }
  const db = getDb();
  const negotiation = db
    .select()
    .from(negotiations)
    .where(and(eq(negotiations.orgId, user.orgId), eq(negotiations.id, data.negotiationId)))
    .get();
  if (!negotiation) return actionError("Negotiation not found.");
  if (negotiation.status !== "active") {
    return actionError("Rounds can only be recorded on an active negotiation.");
  }

  const requirement = db
    .select()
    .from(requirements)
    .where(
      and(
        eq(requirements.orgId, user.orgId),
        eq(requirements.id, negotiation.requirementId),
      ),
    )
    .get();
  if (!requirement) return actionError("Requirement not found.");
  if (
    requirement.status === "approved" ||
    requirement.status === "closed" ||
    requirement.status === "cancelled"
  ) {
    return actionError(`Requirement is ${requirement.status}; no new rounds allowed.`);
  }

  const landed = computeLandedCost({
    unitPricePaise: data.unitPrice,
    quantity: requirement.quantity,
    gstRateBp: negotiation.currentGstRateBp,
    gstIncluded: negotiation.currentGstIncluded,
    transportPaise: data.transport,
    packagingPaise: data.packaging,
    otherPaise: data.other,
  });

  if (
    data.actor === "buyer" &&
    data.kind === "counteroffer" &&
    negotiation.maxUnitPaise !== null &&
    landed.landedUnitPaise > negotiation.maxUnitPaise
  ) {
    return actionError(
      "Buyer counteroffer exceeds your walk-away landed unit limit. Lower the offer or adjust the walk-away bound.",
      { unitPrice: "Exceeds walk-away limit." },
    );
  }

  const roundId = randomUUID();
  const now = new Date().toISOString();
  const resolvedCreditDays = data.creditDays ?? parseCreditDays(data.paymentTerms);
  let txError: string | null = null;

  db.transaction((tx) => {
    const latest = tx
      .select()
      .from(negotiations)
      .where(
        and(eq(negotiations.orgId, user.orgId), eq(negotiations.id, negotiation.id)),
      )
      .get();
    if (!latest || latest.status !== "active") {
      txError = "Rounds can only be recorded on an active negotiation.";
      return;
    }

    if (String(latest.roundCount) !== formData.get("expectedRound")) {
      txError = "A newer round is available. Refresh and review it before recording your terms.";
      return;
    }

    if (inboundId) {
      const request = tx.select().from(requirements)
        .where(and(eq(requirements.orgId, user.orgId), eq(requirements.id, latest.requirementId))).get();
      if (!request || request.updatedAt !== requirement.updatedAt ||
          ["approved", "closed", "cancelled"].includes(request.status)) {
        txError = "Requirement changed. Refresh before recording the reply.";
        return;
      }
      const source = tx.select().from(inboundMessages)
        .where(and(eq(inboundMessages.orgId, user.orgId), eq(inboundMessages.id, inboundId))).get();
      if (!source || source.status !== "pending_review" || source.supplierId !== latest.supplierId ||
          (source.requirementId !== null && source.requirementId !== latest.requirementId)) {
        txError = "This reply has been reviewed or does not match this negotiation. Reopen the inbox.";
        return;
      }
      tx.update(inboundMessages).set({ status: "confirmed", requirementId: latest.requirementId })
        .where(and(eq(inboundMessages.orgId, user.orgId), eq(inboundMessages.id, source.id))).run();
      writeAudit(tx, {
        orgId: user.orgId, userId: user.id, action: "inbound.confirm_revision",
        entityType: "inbound_message", entityId: inboundId,
        detail: { negotiationId: latest.id, roundId },
      });
    }

    const nextRound = latest.roundCount + 1;
    tx.insert(negotiationRounds)
      .values({
        id: roundId,
        inboundId,
        orgId: user.orgId,
        negotiationId: latest.id,
        roundNumber: nextRound,
        actor: data.actor,
        kind: data.kind,
        unitPricePaise: data.unitPrice,
        gstRateBp: latest.currentGstRateBp,
        gstIncluded: latest.currentGstIncluded,
        transportPaise: data.transport,
        packagingPaise: data.packaging,
        otherPaise: data.other,
        gstPaise: landed.gstPaise,
        landedTotalPaise: landed.landedTotalPaise,
        landedUnitPaise: landed.landedUnitPaise,
        deliveryDays: data.deliveryDays,
        paymentTerms: data.paymentTerms,
        creditDays: resolvedCreditDays,
        moq: data.moq,
        qualityTerms: data.qualityTerms,
        message: inboundId ? "" : data.message,
        rationale: data.rationale,
        createdBy: user.id,
        createdAt: now,
      })
      .run();

    tx.update(negotiations)
      .set({
        currentActor: data.actor,
        currentUnitPricePaise: data.unitPrice,
        currentTransportPaise: data.transport,
        currentPackagingPaise: data.packaging,
        currentOtherPaise: data.other,
        currentGstPaise: landed.gstPaise,
        currentLandedTotalPaise: landed.landedTotalPaise,
        currentLandedUnitPaise: landed.landedUnitPaise,
        currentDeliveryDays: data.deliveryDays,
        currentPaymentTerms: data.paymentTerms,
        currentCreditDays: resolvedCreditDays,
        currentMoq: data.moq,
        roundCount: nextRound,
        updatedAt: now,
      })
      .where(and(eq(negotiations.orgId, user.orgId), eq(negotiations.id, latest.id)))
      .run();

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "negotiation.round",
      entityType: "negotiation",
      entityId: latest.id,
      detail: {
        inboundId,
        roundNumber: nextRound,
        actor: data.actor,
        kind: data.kind,
        landedTotalPaise: landed.landedTotalPaise,
        landedUnitPaise: landed.landedUnitPaise,
      },
    });
  }, { behavior: "immediate" });

  if (txError) return actionError(txError);
  revalidateNegotiationPaths(negotiation.requirementId, negotiation.supplierId, negotiation.id);
  redirect(`/app/negotiations/${negotiation.id}` + (inboundId ? `#round-${negotiation.roundCount + 1}` : ""));
}

export async function submitAgreement(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") return actionError("Viewers cannot approve agreements.");

  const parsed = parseForm(submitAgreementSchema, formData);
  if (!parsed.ok) return parsed;

  const { negotiationId, quoteId, overrideReason, outcomeNote } = parsed.data;
  if (!negotiationId && !quoteId) {
    return actionError("Select a negotiation or quote to approve.");
  }

  const result = getDb().transaction((tx) => {
    const actor = tx.select({ role: users.role, disabled: users.disabledAt }).from(users)
      .where(and(eq(users.orgId, user.orgId), eq(users.id, user.id))).get();
    if (!actor || actor.disabled || actor.role !== user.role) {
      return actionError("Your workspace access changed. Sign in again.");
    }
    if (quoteId && negotiationId) return actionError("Select only one offer to review.");
    const org = tx
      .select()
      .from(organizations)
      .where(eq(organizations.id, user.orgId))
      .get();
    if (!org) return actionError("Organization not found.");

    const negotiation = negotiationId
      ? tx
          .select()
          .from(negotiations)
          .where(and(eq(negotiations.orgId, user.orgId), eq(negotiations.id, negotiationId)))
          .get()
      : tx
          .select()
          .from(negotiations)
          .where(and(eq(negotiations.orgId, user.orgId), eq(negotiations.quoteId, quoteId)))
          .get();

    if (negotiationId && !negotiation) return actionError("Negotiation not found.");
    const targetQuote = negotiation
      ? tx
          .select()
          .from(quotes)
          .where(and(eq(quotes.orgId, user.orgId), eq(quotes.id, negotiation.quoteId)))
          .get()
      : tx
          .select()
          .from(quotes)
          .where(and(eq(quotes.orgId, user.orgId), eq(quotes.id, quoteId)))
          .get();

    if (!targetQuote) return actionError("Quote not found.");

    const requirement = tx
      .select()
      .from(requirements)
      .where(
        and(
          eq(requirements.orgId, user.orgId),
          eq(requirements.id, targetQuote.requirementId),
        ),
      )
      .get();
    if (!requirement) return actionError("Requirement not found.");
    if (
      requirement.status === "approved" ||
      requirement.status === "closed" ||
      requirement.status === "cancelled"
    ) {
      return actionError(`Requirement is already ${requirement.status}.`);
    }

    if (negotiation && negotiation.status === "agreed") {
      return actionError("This negotiation is already approved.");
    }
    if (
      negotiation &&
      negotiation.status !== "active" &&
      negotiation.status !== "pending_approval"
    ) {
      return actionError("Reopen the negotiation before approving it.");
    }

    const lastRound = negotiation && negotiation.roundCount > 0
      ? tx.select({ kind: negotiationRounds.kind }).from(negotiationRounds)
          .where(and(
            eq(negotiationRounds.orgId, user.orgId),
            eq(negotiationRounds.negotiationId, negotiation.id),
            eq(negotiationRounds.roundNumber, negotiation.roundCount),
          )).get()
      : null;
    const blocker = offerBlocker(targetQuote, requirement.quantity, todayIST(), negotiation, lastRound?.kind);
    if (blocker) return actionError(blocker);

    const supplier = tx.select({ name: suppliers.name }).from(suppliers)
      .where(and(eq(suppliers.orgId, user.orgId), eq(suppliers.id, targetQuote.supplierId))).get();
    if (!supplier) return actionError("Supplier not found.");
    const review = agreementReview(requirement, targetQuote, negotiation ?? null,
      org.approvalThresholdPaise, user.role, supplier.name);
    if (review.error) return actionError(review.error);
    if (review.version !== formData.get("reviewVersion") || (quoteId && negotiation)) {
      return actionError("The offer or approval terms changed. Refresh and review the latest terms before submitting.");
    }
    if (negotiation?.status === "pending_approval" && user.role !== "owner") {
      return actionError("This offer is awaiting an owner’s decision.");
    }

    const conflicting = tx
      .select({ id: negotiations.id })
      .from(negotiations)
      .where(
        and(
          eq(negotiations.orgId, user.orgId),
          eq(negotiations.requirementId, requirement.id),
          sql`${negotiations.status} in ('agreed','pending_approval')`,
          negotiation ? ne(negotiations.id, negotiation.id) : undefined,
        ),
      )
      .get();
    if (conflicting) {
      return actionError(
        "Another supplier offer for this requirement is already approved or awaiting owner approval.",
      );
    }

    const effectiveTotal = negotiation
      ? negotiation.currentLandedTotalPaise
      : targetQuote.landedTotalPaise;
    const effectiveUnit = negotiation
      ? negotiation.currentLandedUnitPaise
      : targetQuote.landedUnitPaise;
    const effectiveMaxUnit = negotiation ? negotiation.maxUnitPaise : requirement.maxUnitPaise;

    const decision = evaluatePolicy({
      landedTotalPaise: effectiveTotal,
      landedUnitPaise: effectiveUnit,
      maxUnitPaise: effectiveMaxUnit,
      approvalThresholdPaise: org.approvalThresholdPaise,
      role: user.role,
      overrideReason,
    });

    if (!decision.allowed) {
      return actionError(decision.reason);
    }

    const now = new Date().toISOString();
    const nextStatus = decision.decision === "pending_approval" ? "pending_approval" : "agreed";
    let resolvedNegotiationId = negotiation?.id ?? "";

    if (!negotiation) {
      resolvedNegotiationId = randomUUID();
      const { pastRecords } = getSupplierNegotiationHistory(
        user.orgId,
        targetQuote.supplierId,
      );
      const metrics = getSupplierMetrics(user.orgId, targetQuote.supplierId);
      const profile = buildSupplierNegotiationProfile(pastRecords, metrics.quoteCount);
      const benchmark = computeBenchmark(
        getBenchmarkObservations(user.orgId, requirement.productKey, requirement.unit),
      );
      const creditDays = parseCreditDays(targetQuote.paymentTerms);
      const strategy = deriveStrategy({
        quote: {
          unitPricePaise: targetQuote.unitPricePaise,
          gstRateBp: targetQuote.gstRateBp,
          gstIncluded: targetQuote.gstIncluded,
          transportPaise: targetQuote.transportPaise,
          packagingPaise: targetQuote.packagingPaise,
          otherPaise: targetQuote.otherPaise,
          landedTotalPaise: targetQuote.landedTotalPaise,
          landedUnitPaise: targetQuote.landedUnitPaise,
          deliveryDays: targetQuote.deliveryDays,
          paymentTerms: targetQuote.paymentTerms,
          creditDays,
          moq: targetQuote.moq,
        },
        quantity: requirement.quantity,
        unit: requirement.unit,
        requirementTargetUnitPaise: requirement.targetUnitPaise,
        requirementMaxUnitPaise: requirement.maxUnitPaise,
        benchmark,
        profile,
      });

      tx.insert(negotiations)
        .values({
          id: resolvedNegotiationId,
          orgId: user.orgId,
          requirementId: requirement.id,
          quoteId: targetQuote.id,
          supplierId: targetQuote.supplierId,
          status: nextStatus,
          targetUnitPaise: strategy.targetUnitPaise,
          maxUnitPaise: strategy.maxUnitPaise,
          openingUnitPaise: strategy.openingUnitPaise,
          currentActor: "supplier",
          currentUnitPricePaise: targetQuote.unitPricePaise,
          currentGstRateBp: targetQuote.gstRateBp,
          currentGstIncluded: targetQuote.gstIncluded,
          currentTransportPaise: targetQuote.transportPaise,
          currentPackagingPaise: targetQuote.packagingPaise,
          currentOtherPaise: targetQuote.otherPaise,
          currentGstPaise: targetQuote.gstPaise,
          currentLandedTotalPaise: targetQuote.landedTotalPaise,
          currentLandedUnitPaise: targetQuote.landedUnitPaise,
          currentDeliveryDays: targetQuote.deliveryDays,
          currentPaymentTerms: targetQuote.paymentTerms,
          currentCreditDays: creditDays,
          currentMoq: targetQuote.moq,
          roundCount: 0,
          submittedBy: user.id,
          submittedAt: now,
          approvedBy: nextStatus === "agreed" ? user.id : null,
          approvedAt: nextStatus === "agreed" ? now : null,
          overrideReason,
          outcomeNote,
          createdBy: user.id,
          createdAt: now,
          updatedAt: now,
        })
        .run();
    } else {
      tx.update(negotiations)
        .set({
          status: nextStatus,
          submittedBy: negotiation.submittedBy ?? user.id,
          submittedAt: negotiation.submittedAt ?? now,
          approvedBy: nextStatus === "agreed" ? user.id : null,
          approvedAt: nextStatus === "agreed" ? now : null,
          overrideReason,
          outcomeNote: outcomeNote || negotiation.outcomeNote,
          updatedAt: now,
        })
        .where(and(eq(negotiations.orgId, user.orgId), eq(negotiations.id, negotiation.id)))
        .run();
    }

    if (nextStatus === "agreed") {
      tx.update(requirements)
        .set({ status: "approved", updatedAt: now })
        .where(and(eq(requirements.orgId, user.orgId), eq(requirements.id, requirement.id)))
        .run();
    } else if (nextStatus === "pending_approval") {
      recordNotification(tx, {
        orgId: user.orgId,
        recipientRole: "owner",
        kind: "approval_needed",
        title: `Agreement approval needed: ${requirement.productName}`,
        body: `Total ${formatINR(effectiveTotal)} requires owner sign-off (${decision.reason}).`,
        linkUrl: `/app/negotiations/${resolvedNegotiationId}`,
        entityType: "negotiation",
        entityId: resolvedNegotiationId,
        dedupeKey: `approval_needed:negotiation:${resolvedNegotiationId}`,
        refreshOnConflict: true,
      });
    }

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action:
        nextStatus === "agreed" ? "negotiation.approve" : "negotiation.submit_approval",
      entityType: "negotiation",
      entityId: resolvedNegotiationId,
      detail: {
        requirementId: requirement.id,
        supplierId: targetQuote.supplierId,
        landedTotalPaise: effectiveTotal,
        landedUnitPaise: effectiveUnit,
        approvalThresholdPaise: org.approvalThresholdPaise,
        overrideReason,
        policyReason: decision.reason,
        reviewVersion: review.version,
        reviewedRound: review.round,
      },
    });
    return { requirementId: requirement.id, supplierId: targetQuote.supplierId, id: resolvedNegotiationId };
  }, { behavior: "immediate" });

  if ("ok" in result) return result;
  revalidateNegotiationPaths(result.requirementId, result.supplierId, result.id);
  redirect(`/app/negotiations/${result.id}`);
}

export async function returnNegotiationToActive(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") return actionError("Viewers cannot reopen negotiations.");

  const parsed = parseForm(reopenNegotiationSchema, formData);
  if (!parsed.ok) return parsed;

  const db = getDb();
  const negotiation = db
    .select()
    .from(negotiations)
    .where(
      and(
        eq(negotiations.orgId, user.orgId),
        eq(negotiations.id, parsed.data.negotiationId),
      ),
    )
    .get();
  if (!negotiation) return actionError("Negotiation not found.");
  if (negotiation.status === "agreed") {
    return actionError("Agreed negotiations cannot be reopened.");
  }

  const requirement = db
    .select()
    .from(requirements)
    .where(
      and(
        eq(requirements.orgId, user.orgId),
        eq(requirements.id, negotiation.requirementId),
      ),
    )
    .get();
  if (!requirement) return actionError("Requirement not found.");
  if (
    requirement.status === "approved" ||
    requirement.status === "closed" ||
    requirement.status === "cancelled"
  ) {
    return actionError(`Cannot reopen on a ${requirement.status} requirement.`);
  }

  const now = new Date().toISOString();
  db.transaction((tx) => {
    tx.update(negotiations)
      .set({
        status: "active",
        submittedBy: null,
        submittedAt: null,
        approvedBy: null,
        approvedAt: null,
        outcomeNote: parsed.data.outcomeNote || negotiation.outcomeNote,
        updatedAt: now,
      })
      .where(eq(negotiations.id, negotiation.id))
      .run();

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "negotiation.reopen",
      entityType: "negotiation",
      entityId: negotiation.id,
      detail: { from: negotiation.status, note: parsed.data.outcomeNote },
    });
  });

  revalidateNegotiationPaths(negotiation.requirementId, negotiation.supplierId, negotiation.id);
  redirect(`/app/negotiations/${negotiation.id}`);
}

export async function closeNegotiation(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "viewer") return actionError("Viewers cannot close negotiations.");

  const parsed = parseForm(closeNegotiationSchema, formData);
  if (!parsed.ok) return parsed;

  const db = getDb();
  const negotiation = db
    .select()
    .from(negotiations)
    .where(
      and(
        eq(negotiations.orgId, user.orgId),
        eq(negotiations.id, parsed.data.negotiationId),
      ),
    )
    .get();
  if (!negotiation) return actionError("Negotiation not found.");
  if (negotiation.status === "agreed") {
    return actionError("Agreed negotiations cannot be closed as walked away or rejected.");
  }
  if (
    negotiation.status === "pending_approval" &&
    parsed.data.status === "rejected" &&
    user.role !== "owner"
  ) {
    return actionError("Only an owner can reject a pending approval.");
  }

  const now = new Date().toISOString();
  db.transaction((tx) => {
    tx.update(negotiations)
      .set({
        status: parsed.data.status,
        outcomeNote: parsed.data.outcomeNote || negotiation.outcomeNote,
        updatedAt: now,
      })
      .where(eq(negotiations.id, negotiation.id))
      .run();

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "negotiation.close",
      entityType: "negotiation",
      entityId: negotiation.id,
      detail: { status: parsed.data.status, note: parsed.data.outcomeNote },
    });
  });

  revalidateNegotiationPaths(negotiation.requirementId, negotiation.supplierId, negotiation.id);
  redirect(`/app/negotiations/${negotiation.id}`);
}

export async function draftLocalQuestion(priority: string) {
  const user = await requireUser();
  if (user.role !== "owner" && user.role !== "buyer") return null;
  return localQuestion(priority);
}

export async function rehearseScenario(negotiationId: string, scenario: string) {
  const user = await requireUser();
  if ((user.role !== "owner" && user.role !== "buyer") || typeof negotiationId !== "string") return null;
  const deal = getDb().select({ supplierId: negotiations.supplierId }).from(negotiations)
    .where(and(eq(negotiations.orgId, user.orgId), eq(negotiations.id, negotiationId),
      eq(negotiations.status, "active"))).get();
  if (!deal) return null;
  const history = getSupplierNegotiationHistory(user.orgId, deal.supplierId, negotiationId);
  const past = history.pastRecords.filter(item => item.status === "agreed");
  const priority = scenario === "credit-terms" ? "credit" : scenario === "freight-waiver" ? "freight" : "price";
  const seen = past.some(item => priority === "credit"
    ? (item.finalCreditDays ?? 0) > (item.initialCreditDays ?? 0)
    : priority === "freight" ? item.initialTransportPaise > 0 && item.finalTransportPaise === 0
    : item.finalLandedUnitPaise < item.initialLandedUnitPaise);
  return localQuestion(priority, past.length < 2 ? "limited" : seen ? "familiar" : "unseen");
}

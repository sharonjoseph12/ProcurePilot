import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  closeNegotiation,
  returnNegotiationToActive,
  recordNegotiationRound,
  submitAgreement,
  updateNegotiationStrategy,
} from "@/app/actions/negotiations";
import { sendChannelMessage } from "@/app/actions/integrations";
import { createPurchaseOrder } from "@/app/actions/orders";
import { ActionForm } from "@/components/action-form";
import { CopyButton } from "@/components/copy-button";
import { NegotiationWorkbench } from "@/components/negotiation-workbench";
import {
  Badge,
  Card,
  Fact,
  Field,
  NegotiationStatusBadge,
  PageHeader,
  SourceNote,
  Stat,
  StatusBadge,
} from "@/components/ui";
import { computeBenchmark } from "@/lib/benchmark";
import { getChannelStatus } from "@/lib/channels";
import { formatDateTime, formatINR, paiseToRupeeInput } from "@/lib/format";
import {
  buildSimulatorScenarios,
  buildSupplierNegotiationProfile,
  deriveStrategy,
  evaluatePolicy,
  parseCreditDays,
} from "@/lib/negotiation";
import {
  getBenchmarkObservations,
  getNegotiationDetail,
  getOrganization,
  getPurchaseOrderByNegotiation,
  getSupplierMetrics,
  getSupplierNegotiationHistory,
} from "@/lib/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Negotiation" };

export default async function NegotiationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const detail = getNegotiationDetail(user.orgId, id);
  if (!detail) notFound();

  const { negotiation, requirement, supplier, quote, rounds, submittedByName, approvedByName } =
    detail;
  const existingPo = getPurchaseOrderByNegotiation(user.orgId, negotiation.id);
  const org = getOrganization(user.orgId);
  const approvalThresholdPaise = org?.approvalThresholdPaise ?? 0;

  const { pastRecords } = getSupplierNegotiationHistory(
    user.orgId,
    supplier.id,
    negotiation.id,
  );
  const supplierMetrics = getSupplierMetrics(user.orgId, supplier.id);
  const profile = buildSupplierNegotiationProfile(
    pastRecords,
    supplierMetrics.quoteCount,
  );
  const benchmark = computeBenchmark(
    getBenchmarkObservations(user.orgId, requirement.productKey),
  );

  const baseline = {
    unitPricePaise: negotiation.currentUnitPricePaise,
    gstRateBp: negotiation.currentGstRateBp,
    gstIncluded: negotiation.currentGstIncluded,
    transportPaise: negotiation.currentTransportPaise,
    packagingPaise: negotiation.currentPackagingPaise,
    otherPaise: negotiation.currentOtherPaise,
    landedTotalPaise: negotiation.currentLandedTotalPaise,
    landedUnitPaise: negotiation.currentLandedUnitPaise,
    deliveryDays: negotiation.currentDeliveryDays,
    paymentTerms: negotiation.currentPaymentTerms,
    creditDays: negotiation.currentCreditDays,
    moq: negotiation.currentMoq,
  };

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
      creditDays: parseCreditDays(quote.paymentTerms),
      moq: quote.moq,
    },
    quantity: requirement.quantity,
    unit: requirement.unit,
    requirementTargetUnitPaise: negotiation.targetUnitPaise,
    requirementMaxUnitPaise: negotiation.maxUnitPaise,
    benchmark,
    profile,
  });

  const scenarios = buildSimulatorScenarios({
    baseline,
    initialLandedTotalPaise: quote.landedTotalPaise,
    initialLandedUnitPaise: quote.landedUnitPaise,
    quantity: requirement.quantity,
    unit: requirement.unit,
    targetUnitPaise: negotiation.targetUnitPaise,
    maxUnitPaise: negotiation.maxUnitPaise,
    openingUnitPaise: negotiation.openingUnitPaise,
    profile,
  });

  const policyPreview = evaluatePolicy({
    landedTotalPaise: negotiation.currentLandedTotalPaise,
    landedUnitPaise: negotiation.currentLandedUnitPaise,
    maxUnitPaise: negotiation.maxUnitPaise,
    approvalThresholdPaise,
    role: user.role,
    overrideReason: "check",
  });

  const totalSavings = quote.landedTotalPaise - negotiation.currentLandedTotalPaise;
  const unitSavings = quote.landedUnitPaise - negotiation.currentLandedUnitPaise;
  const canWrite = user.role !== "viewer";
  const channelStatus = getChannelStatus();
  const requirementOpen =
    requirement.status !== "approved" &&
    requirement.status !== "closed" &&
    requirement.status !== "cancelled";
  const isActive = negotiation.status === "active" && requirementOpen;

  return (
    <div className="app-page">
      <div className="row">
        <Link className="link-button" href={`/app/requirements/${requirement.id}`}>
          ← Back to requirement
        </Link>
        <span className="meta">·</span>
        <Link className="link-button" href="/app/negotiations">
          All negotiations
        </Link>
      </div>

      <PageHeader
        eyebrow="Negotiation"
        title={`${supplier.name} · ${requirement.title}`}
        description={`${requirement.quantity.toLocaleString("en-IN")} ${requirement.unit} of ${requirement.productName}${
          requirement.specs ? ` · ${requirement.specs}` : ""
        }`}
        actions={
          <div className="row">
            <NegotiationStatusBadge status={negotiation.status} />
            <StatusBadge status={requirement.status} />
          </div>
        }
      />

      <section className="grid-4" aria-label="Commercial summary">
        <Stat
          label="Initial landed / unit"
          value={formatINR(quote.landedUnitPaise)}
          hint={`Total ${formatINR(quote.landedTotalPaise)}`}
        />
        <Stat
          label="Current landed / unit"
          value={formatINR(negotiation.currentLandedUnitPaise)}
          hint={
            totalSavings > 0
              ? `Saved ${formatINR(totalSavings)} (${formatINR(unitSavings)}/${requirement.unit})`
              : totalSavings < 0
                ? `Over initial ${formatINR(Math.abs(totalSavings))}`
                : `Total ${formatINR(negotiation.currentLandedTotalPaise)}`
          }
        />
        <Stat
          label="Target landed / unit"
          value={formatINR(negotiation.targetUnitPaise)}
          hint={`Suggested opening ${formatINR(negotiation.openingUnitPaise)}`}
        />
        <Stat
          label="Walk-away limit"
          value={
            negotiation.maxUnitPaise ? formatINR(negotiation.maxUnitPaise) : "Not set"
          }
          hint={
            approvalThresholdPaise > 0
              ? `Org approval gate ${formatINR(approvalThresholdPaise)}`
              : "No org threshold gate"
          }
        />
      </section>

      <section className="grid-2" style={{ alignItems: "start" }}>
        <Card
          title="Supplier negotiation profile"
          description="Built from completed negotiations and quotes in your workspace."
          actions={
            <Badge
              tone={
                profile.evidenceConfidence === "high"
                  ? "solid"
                  : profile.evidenceConfidence === "medium"
                    ? "muted"
                    : "outline"
              }
            >
              {profile.evidenceConfidence === "insufficient"
                ? "Insufficient supplier history"
                : `${profile.evidenceConfidence} confidence`}
            </Badge>
          }
        >
          <div className="grid-3" style={{ marginBottom: "0.9rem" }}>
            <Fact label="Prior completed">{profile.completedCount}</Fact>
            <Fact label="Agreed">{profile.agreedCount}</Fact>
            <Fact label="Avg concession">
              {profile.averageConcessionBp !== null
                ? `${(profile.averageConcessionBp / 100).toFixed(1)}%`
                : "Not enough data"}
            </Fact>
          </div>
          <ul style={{ margin: 0, paddingLeft: "1.1rem" }} className="stack-sm">
            {profile.patterns.map((pattern) => (
              <li key={pattern} className="meta">
                {pattern}
              </li>
            ))}
          </ul>
          <div style={{ marginTop: "0.9rem" }}>
            <Link className="link" href={`/app/suppliers/${supplier.id}`}>
              Open supplier intelligence →
            </Link>
          </div>
        </Card>

        <Card
          title="Strategy & commercial bounds"
          description="Target, walk-away limit, and opening offer governing counteroffer checks."
        >
          <div className="stack-sm" style={{ marginBottom: "1rem" }}>
            <p className="eyebrow">Recommended levers for this quote</p>
            <ul style={{ margin: 0, paddingLeft: "1.1rem" }} className="stack-sm">
              {strategy.recommendedLevers.map((lever) => (
                <li key={lever} className="meta">
                  {lever}
                </li>
              ))}
            </ul>
          </div>

          {canWrite && negotiation.status !== "agreed" && requirementOpen ? (
            <ActionForm action={updateNegotiationStrategy} submitLabel="Update bounds">
              <input type="hidden" name="negotiationId" value={negotiation.id} />
              <div className="field-grid">
                <Field label="Target landed / unit" htmlFor="targetUnitPrice" required>
                  <input
                    className="input"
                    id="targetUnitPrice"
                    name="targetUnitPrice"
                    inputMode="decimal"
                    defaultValue={paiseToRupeeInput(negotiation.targetUnitPaise)}
                    required
                  />
                </Field>
                <Field label="Walk-away landed / unit" htmlFor="maxUnitPrice">
                  <input
                    className="input"
                    id="maxUnitPrice"
                    name="maxUnitPrice"
                    inputMode="decimal"
                    placeholder="Optional"
                    defaultValue={paiseToRupeeInput(negotiation.maxUnitPaise)}
                  />
                </Field>
                <Field
                  label="Opening unit offer (ex-freight)"
                  htmlFor="openingUnitPrice"
                  required
                  full
                >
                  <input
                    className="input"
                    id="openingUnitPrice"
                    name="openingUnitPrice"
                    inputMode="decimal"
                    defaultValue={paiseToRupeeInput(negotiation.openingUnitPaise)}
                    required
                  />
                </Field>
              </div>
            </ActionForm>
          ) : (
            <div className="grid-3">
              <Fact label="Target">{formatINR(negotiation.targetUnitPaise)}</Fact>
              <Fact label="Walk-away">
                {negotiation.maxUnitPaise ? formatINR(negotiation.maxUnitPaise) : "Not set"}
              </Fact>
              <Fact label="Opening unit">{formatINR(negotiation.openingUnitPaise)}</Fact>
            </div>
          )}
        </Card>
      </section>

      <Card
        title="Offer & counteroffer ledger"
        description="Chronological record of the initial quotation and every negotiation round."
      >
        <div className="stack">
          <div className="card card-tight" style={{ background: "var(--wash)" }}>
            <div className="spread">
              <div className="row">
                <Badge tone="outline">Initial quote</Badge>
                <strong>{supplier.name}</strong>
              </div>
              <span className="meta">{formatDateTime(quote.createdAt)}</span>
            </div>
            <div className="grid-4" style={{ marginTop: "0.75rem" }}>
              <Fact label="Unit price">{formatINR(quote.unitPricePaise)}</Fact>
              <Fact label="Freight / other">
                {formatINR(quote.transportPaise + quote.packagingPaise + quote.otherPaise)}
              </Fact>
              <Fact label="Landed / unit">{formatINR(quote.landedUnitPaise)}</Fact>
              <Fact label="Landed total">{formatINR(quote.landedTotalPaise)}</Fact>
            </div>
            <p className="meta" style={{ marginTop: "0.5rem" }}>
              Terms: {quote.paymentTerms || "Not stated"} ·{" "}
              {quote.deliveryDays ? `${quote.deliveryDays} days delivery` : "Delivery unstated"}
              {quote.moq ? ` · MOQ ${quote.moq.toLocaleString("en-IN")}` : ""}
            </p>
          </div>

          {rounds.length === 0 ? (
            <p className="meta">
              No counteroffer rounds recorded yet. Use the simulator or round composer below to
              prepare your opening offer.
            </p>
          ) : (
            rounds.map((round) => {
              const deltaTotal = quote.landedTotalPaise - round.landedTotalPaise;
              return (
                <div key={round.id} className="card card-tight">
                  <div className="spread">
                    <div className="row">
                      <Badge tone={round.actor === "buyer" ? "solid" : "muted"}>
                        Round {round.roundNumber} ·{" "}
                        {round.actor === "buyer" ? "Buyer" : "Supplier"}
                      </Badge>
                      <span className="meta">
                        {round.kind === "counteroffer"
                          ? "Counteroffer"
                          : round.kind === "supplier_offer"
                            ? "Revised offer"
                            : "Note"}
                      </span>
                    </div>
                    <span className="meta">{formatDateTime(round.createdAt)}</span>
                  </div>

                  <div className="grid-4" style={{ marginTop: "0.75rem" }}>
                    <Fact label="Unit price">{formatINR(round.unitPricePaise)}</Fact>
                    <Fact label="Freight / extras">
                      {formatINR(round.transportPaise + round.packagingPaise + round.otherPaise)}
                    </Fact>
                    <Fact label="Landed / unit">
                      <strong>{formatINR(round.landedUnitPaise)}</strong>
                    </Fact>
                    <Fact label="Vs initial quote">
                      {deltaTotal >= 0
                        ? `Saved ${formatINR(deltaTotal)}`
                        : `+${formatINR(Math.abs(deltaTotal))}`}
                    </Fact>
                  </div>

                  <p className="meta" style={{ marginTop: "0.5rem" }}>
                    Terms: {round.paymentTerms || "Not stated"} ·{" "}
                    {round.deliveryDays ? `${round.deliveryDays} days` : "Delivery unstated"}
                    {round.moq ? ` · MOQ ${round.moq.toLocaleString("en-IN")}` : ""}
                    {round.qualityTerms ? ` · Quality: ${round.qualityTerms}` : ""}
                  </p>
                  {round.rationale ? (
                    <p className="hint" style={{ marginTop: "0.35rem" }}>
                      Rationale: {round.rationale}
                    </p>
                  ) : null}
                  {round.message ? (
                    <div style={{ marginTop: "0.65rem" }} className="stack-sm">
                      <div className="spread" style={{ flexWrap: "wrap" }}>
                        <span className="eyebrow">Message</span>
                        <div className="row" style={{ flexWrap: "wrap" }}>
                          <CopyButton text={round.message} />
                          {canWrite && round.actor === "buyer" && round.kind === "counteroffer" ? (
                            <>
                              {channelStatus.whatsapp.configured ? (
                                <ActionForm
                                  action={sendChannelMessage}
                                  submitLabel="Send WhatsApp"
                                  submitClassName="btn btn-ghost btn-sm"
                                  inline
                                >
                                  <input type="hidden" name="entityType" value="negotiation_round" />
                                  <input type="hidden" name="entityId" value={round.id} />
                                  <input type="hidden" name="channel" value="whatsapp" />
                                </ActionForm>
                              ) : null}
                              {channelStatus.email.configured ? (
                                <ActionForm
                                  action={sendChannelMessage}
                                  submitLabel="Send Email"
                                  submitClassName="btn btn-ghost btn-sm"
                                  inline
                                >
                                  <input type="hidden" name="entityType" value="negotiation_round" />
                                  <input type="hidden" name="entityId" value={round.id} />
                                  <input type="hidden" name="channel" value="email" />
                                </ActionForm>
                              ) : null}
                              {!channelStatus.whatsapp.configured &&
                              !channelStatus.email.configured ? (
                                <span className="hint" style={{ margin: 0 }}>
                                  Manual copy mode (live channel env not configured)
                                </span>
                              ) : null}
                            </>
                          ) : null}
                        </div>
                      </div>
                      <pre
                        style={{
                          whiteSpace: "pre-wrap",
                          margin: 0,
                          padding: "0.65rem",
                          background: "var(--wash)",
                          borderRadius: "10px",
                          fontSize: "0.82rem",
                          fontFamily: "var(--font-sans-stack)",
                        }}
                      >
                        {round.message}
                      </pre>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </Card>

      {isActive ? (
        <NegotiationWorkbench
          action={recordNegotiationRound}
          negotiationId={negotiation.id}
          quantity={requirement.quantity}
          unit={requirement.unit}
          productName={requirement.productName}
          supplierName={supplier.name}
          contactName={supplier.contactName}
          gstRateBp={negotiation.currentGstRateBp}
          gstIncluded={negotiation.currentGstIncluded}
          maxUnitPaise={negotiation.maxUnitPaise}
          initialLandedTotalPaise={quote.landedTotalPaise}
          initialLandedUnitPaise={quote.landedUnitPaise}
          current={{
            unitPricePaise: negotiation.currentUnitPricePaise,
            transportPaise: negotiation.currentTransportPaise,
            packagingPaise: negotiation.currentPackagingPaise,
            otherPaise: negotiation.currentOtherPaise,
            deliveryDays: negotiation.currentDeliveryDays,
            paymentTerms: negotiation.currentPaymentTerms,
            creditDays: negotiation.currentCreditDays,
            moq: negotiation.currentMoq,
          }}
          scenarios={scenarios}
          canEdit={canWrite}
        />
      ) : null}

      <Card
        title="Approval & policy gate"
        description="Final commercial agreements require policy checks before the requirement can move to approved."
      >
        <div className="stack">
          <div className="grid-3">
            <Fact label="Current total">{formatINR(negotiation.currentLandedTotalPaise)}</Fact>
            <Fact label="Organization threshold">
              {approvalThresholdPaise > 0
                ? formatINR(approvalThresholdPaise)
                : "Not configured (0)"}
            </Fact>
            <Fact label="Walk-away check">
              {policyPreview.exceedsWalkAway
                ? `Above limit (${formatINR(negotiation.maxUnitPaise ?? 0)})`
                : negotiation.maxUnitPaise
                  ? `Within limit (${formatINR(negotiation.maxUnitPaise)})`
                  : "No walk-away set"}
            </Fact>
          </div>

          {negotiation.status === "agreed" ? (
            <div className="card card-tight stack-sm" style={{ background: "var(--wash)" }}>
              <div className="spread">
                <div>
                  <p className="eyebrow">Approved agreement</p>
                  <p className="meta" style={{ marginTop: "0.35rem" }}>
                    Approved by <strong>{approvedByName ?? "Owner"}</strong> on{" "}
                    {formatDateTime(negotiation.approvedAt)}
                    {submittedByName ? ` (submitted by ${submittedByName})` : ""}.
                  </p>
                </div>
                {existingPo ? (
                  <Link className="btn btn-sm" href={`/app/orders/${existingPo.id}`}>
                    Open {existingPo.poNumber}
                  </Link>
                ) : canWrite ? (
                  <ActionForm
                    action={createPurchaseOrder}
                    submitLabel="Generate purchase order"
                    submitClassName="btn btn-sm"
                    inline
                  >
                    <input type="hidden" name="negotiationId" value={negotiation.id} />
                  </ActionForm>
                ) : null}
              </div>
              {negotiation.overrideReason ? (
                <p className="meta">
                  Override reason: {negotiation.overrideReason}
                </p>
              ) : null}
              {negotiation.outcomeNote ? (
                <p className="meta">
                  Note: {negotiation.outcomeNote}
                </p>
              ) : null}
            </div>
          ) : negotiation.status === "pending_approval" ? (
            <div className="stack">
              <div className="form-error" role="status" style={{ marginTop: 0 }}>
                Awaiting owner approval · Submitted by {submittedByName ?? "Buyer"} on{" "}
                {formatDateTime(negotiation.submittedAt)}. Landed total (
                {formatINR(negotiation.currentLandedTotalPaise)}) is at or above the
                organization approval threshold ({formatINR(approvalThresholdPaise)}).
              </div>
              {canWrite && requirementOpen ? (
                <div className="stack-sm">
                  {user.role === "owner" ? (
                    <ActionForm
                      action={submitAgreement}
                      submitLabel="Approve agreement (Owner)"
                    >
                      <input type="hidden" name="negotiationId" value={negotiation.id} />
                      {policyPreview.exceedsWalkAway ? (
                        <Field
                          label="Walk-away override reason"
                          htmlFor="overrideReason"
                          required
                        >
                          <input
                            className="input"
                            id="overrideReason"
                            name="overrideReason"
                            placeholder="Explain why you are approving above walk-away"
                            required
                          />
                        </Field>
                      ) : null}
                      <Field label="Approval note" htmlFor="outcomeNote">
                        <input
                          className="input"
                          id="outcomeNote"
                          name="outcomeNote"
                          defaultValue={negotiation.outcomeNote}
                        />
                      </Field>
                    </ActionForm>
                  ) : null}
                  <div className="row">
                    <ActionForm
                      action={returnNegotiationToActive}
                      submitLabel={
                        user.role === "owner"
                          ? "Return for negotiation"
                          : "Withdraw to active"
                      }
                      submitClassName="btn btn-ghost btn-sm"
                      inline
                    >
                      <input type="hidden" name="negotiationId" value={negotiation.id} />
                    </ActionForm>
                    {user.role === "owner" ? (
                      <ActionForm
                        action={closeNegotiation}
                        submitLabel="Reject agreement"
                        submitClassName="btn btn-ghost btn-sm"
                        inline
                      >
                        <input type="hidden" name="negotiationId" value={negotiation.id} />
                        <input type="hidden" name="status" value="rejected" />
                      </ActionForm>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          ) : negotiation.status === "walked_away" || negotiation.status === "rejected" ? (
            <div className="stack-sm">
              <p className="meta">
                Closed as {negotiation.status === "walked_away" ? "walked away" : "rejected"}.
                {negotiation.outcomeNote ? ` Note: ${negotiation.outcomeNote}` : ""}
              </p>
              {canWrite && requirementOpen ? (
                <ActionForm
                  action={returnNegotiationToActive}
                  submitLabel="Reopen negotiation"
                  submitClassName="btn btn-ghost btn-sm"
                  inline
                >
                  <input type="hidden" name="negotiationId" value={negotiation.id} />
                </ActionForm>
              ) : null}
            </div>
          ) : canWrite && requirementOpen ? (
            <div className="stack">
              {policyPreview.exceedsThreshold && user.role === "buyer" ? (
                <SourceNote>
                  Total is at or above the {formatINR(approvalThresholdPaise)} approval
                  threshold. Submitting will route this agreement to an owner for final
                  sign-off.
                </SourceNote>
              ) : null}

              {policyPreview.exceedsWalkAway && user.role !== "owner" ? (
                <div className="form-error" role="status" style={{ marginTop: 0 }}>
                  Current landed unit cost ({formatINR(negotiation.currentLandedUnitPaise)})
                  exceeds the walk-away limit ({formatINR(negotiation.maxUnitPaise ?? 0)}).
                  Record a lower offer or ask an owner to approve with an override reason.
                </div>
              ) : (
                <ActionForm
                  action={submitAgreement}
                  submitLabel={
                    policyPreview.exceedsThreshold && user.role === "buyer"
                      ? "Submit for owner approval"
                      : "Approve agreement"
                  }
                >
                  <input type="hidden" name="negotiationId" value={negotiation.id} />
                  {policyPreview.exceedsWalkAway && user.role === "owner" ? (
                    <Field
                      label="Walk-away override reason"
                      htmlFor="overrideReason"
                      required
                    >
                      <input
                        className="input"
                        id="overrideReason"
                        name="overrideReason"
                        placeholder="Required because landed unit cost exceeds walk-away limit"
                        required
                      />
                    </Field>
                  ) : null}
                  <Field label="Agreement note" htmlFor="outcomeNote">
                    <input
                      className="input"
                      id="outcomeNote"
                      name="outcomeNote"
                      placeholder="Final agreed delivery, packing, or credit notes"
                    />
                  </Field>
                </ActionForm>
              )}

              <div className="row">
                <ActionForm
                  action={closeNegotiation}
                  submitLabel="Mark walked away"
                  submitClassName="btn btn-ghost btn-sm"
                  confirmSubmit="Close this negotiation as walked away?"
                  inline
                >
                  <input type="hidden" name="negotiationId" value={negotiation.id} />
                  <input type="hidden" name="status" value="walked_away" />
                </ActionForm>
              </div>
            </div>
          ) : null}
        </div>
      </Card>
    </div>
  );
}

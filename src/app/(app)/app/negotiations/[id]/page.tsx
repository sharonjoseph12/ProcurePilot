import { revisionDraft } from "@/lib/reply-revision";
import { deliveryRisk } from "@/lib/buying-queue";
import { lastSupplierOffer } from "@/lib/negotiation";
import { AgreementSheet } from "@/components/agreement-sheet";
import { agreementReview } from "@/lib/agreement-review";
import { ContactSupplier } from "@/components/contact-supplier";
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
import { formatDateTime, formatINR, paiseToRupeeInput, todayIST } from "@/lib/format";
import { offerBlocker } from "@/lib/offer-review";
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
  getPendingReply,
  getOrganization,
  getPurchaseOrderByNegotiation,
  getSupplierMetrics,
  getSupplierNegotiationHistory,
} from "@/lib/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Negotiation" };

export default async function NegotiationDetailPage({
  params, searchParams,
}: {
  searchParams: Promise<{ reply?: string | string[] }>;
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const detail = getNegotiationDetail(user.orgId, id);
  if (!detail) notFound();

  const { negotiation, requirement, supplier, quote, rounds, submittedByName, approvedByName } =
    detail;
  const today = todayIST();
  const blocker = offerBlocker(quote, requirement.quantity, today, negotiation, rounds.at(-1)?.kind);
  const existingPo = getPurchaseOrderByNegotiation(user.orgId, negotiation.id);
  const org = getOrganization(user.orgId);
  const approvalThresholdPaise = org?.approvalThresholdPaise ?? 0;
  const review = agreementReview(requirement, quote, negotiation, approvalThresholdPaise, user.role, supplier.name);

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
    getBenchmarkObservations(user.orgId, requirement.productKey, requirement.unit),
  );

  const supplierRound = lastSupplierOffer(rounds);
  const offer = supplierRound ?? quote;
  const latest = rounds.at(-1);
  const baseline = {
    unitPricePaise: offer.unitPricePaise,
    gstRateBp: offer.gstRateBp,
    gstIncluded: offer.gstIncluded,
    transportPaise: offer.transportPaise,
    packagingPaise: offer.packagingPaise,
    otherPaise: offer.otherPaise,
    landedTotalPaise: offer.landedTotalPaise,
    landedUnitPaise: offer.landedUnitPaise,
    deliveryDays: offer.deliveryDays,
    paymentTerms: offer.paymentTerms,
    creditDays: supplierRound?.creditDays ?? parseCreditDays(offer.paymentTerms),
    moq: offer.moq ?? quote.moq,
  };

  const timing = deliveryRisk(today, requirement.deliveryBy, baseline.deliveryDays);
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
  const channelStatus = getChannelStatus(user.orgId);
  const requirementOpen =
    requirement.status !== "approved" &&
    requirement.status !== "closed" &&
    requirement.status !== "cancelled";
  const isActive = negotiation.status === "active" && requirementOpen;
  const { reply } = await searchParams;
  const source = isActive && canWrite && typeof reply === "string"
    ? getPendingReply(user.orgId, reply, supplier.id, requirement.id) : null;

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

      {reply && !source && <SourceNote>
        This reply is unavailable, already reviewed or unrelated to an active negotiation. <Link className="link" href="/app/inbox?view=messages">Return to replies</Link>
      </SourceNote>}
      {isActive && (!reply || source) ? (
        <NegotiationWorkbench
          key={review.version + (source?.id ?? "")}
          source={source ? { ...source, draft: revisionDraft(source.body, requirement.quantity, requirement.unit), validity: quote.validity } : null}
          roundCount={negotiation.roundCount}
          supplierRound={supplierRound?.roundNumber ?? 0}
          proposal={latest?.kind === "counteroffer" ? latest.landedTotalPaise : null}
          blocker={blocker ?? review.error ?? timing}
          target={negotiation.targetUnitPaise}
          localAI={process.env.LOCAL_AI === "true"}
          action={recordNegotiationRound}
          negotiationId={negotiation.id}
          quantity={requirement.quantity}
          unit={requirement.unit}
          productName={requirement.productName}
          supplierName={supplier.name}
          contactName={supplier.contactName}
          gstRateBp={baseline.gstRateBp}
          gstIncluded={baseline.gstIncluded}
          maxUnitPaise={negotiation.maxUnitPaise}
          initialLandedTotalPaise={quote.landedTotalPaise}
          current={baseline}
          scenarios={scenarios}
          canEdit={canWrite}
        />
      ) : null}

      <details className="disclosure">
        <summary>How to negotiate this quote</summary>
        <ol className="stack-sm">
          <li>Review the landed cost, supplier history and suggested limits. Adjust your target and maximum before drafting.</li>
          <li>Compare scenarios, then record a counteroffer. Copy it or choose a connected channel to send it.</li>
          <li>Check <Link className="link" href="/app/inbox?view=messages">supplier replies</Link> and record the supplier’s terms as a new round.</li>
          <li>Submit the agreed terms for approval. The workspace threshold determines when the owner must review.</li>
        </ol>
      </details>

      {!isActive && <section className="grid-4" aria-label="Commercial summary">
        <Stat
          label="Initial landed / unit"
          value={formatINR(quote.landedUnitPaise)}
          hint={`Total ${formatINR(quote.landedTotalPaise)}`}
        />
        <Stat
          label={negotiation.currentActor === "buyer" ? "Buyer proposal / unit" : "Current landed / unit"}
          value={formatINR(negotiation.currentLandedUnitPaise)}
          hint={
            totalSavings > 0
              ? `Below initial ${formatINR(totalSavings)} (${formatINR(unitSavings)}/${requirement.unit})`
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
      </section>}

      <details className="disclosure" open={!isActive}>
        <summary>Supplier history, target and walk-away limit</summary>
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
      </details>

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
                <div id={`round-${round.roundNumber}`} key={round.id} className="card card-tight">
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
                    {round.inboundId && <Link className="link" href={`/app/inbox?view=messages&reply=${encodeURIComponent(round.inboundId)}`}>View original reply →</Link>}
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
                        ? `${formatINR(deltaTotal)} below initial`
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
                          {canWrite && requirementOpen && negotiation.status === "active" && round.roundNumber === negotiation.roundCount && round.actor === "buyer" && round.kind === "counteroffer" ? (
                            <>
                              {(["whatsapp", "email"] as const).map(channel => (
                                <ContactSupplier key={channel} channel={channel} supplierId={supplier.id}
                                  address={channel === "email" ? supplier.email : supplier.phone}
                                  message={round.message} subject={`Counteroffer — ${requirement.productName}`} />
                              ))}
                              {channelStatus.whatsapp.configured ? (
                                <ActionForm
                                  action={sendChannelMessage}
                                  submitLabel="Send WhatsApp"
                                  confirmSubmit={`Send this counteroffer to ${supplier.name} via WhatsApp now?`}
                                  submitClassName="btn btn-ghost btn-sm"
                                  inline
                                >
                                  <input type="hidden" name="entityType" value="negotiation_round" />
                                  <input type="hidden" name="entityId" value={round.id} />
                                  <input type="hidden" name="channel" value="whatsapp" />
                                  <input type="hidden" name="recipient" value={supplier.phone} />
                                  <input type="hidden" name="savedMessage" value={round.message} />
                                </ActionForm>
                              ) : null}
                              {channelStatus.email.configured ? (
                                <ActionForm
                                  action={sendChannelMessage}
                                  submitLabel="Send Email"
                                  confirmSubmit={`Send this counteroffer to ${supplier.name} via Email now?`}
                                  submitClassName="btn btn-ghost btn-sm"
                                  inline
                                >
                                  <input type="hidden" name="entityType" value="negotiation_round" />
                                  <input type="hidden" name="entityId" value={round.id} />
                                  <input type="hidden" name="channel" value="email" />
                                  <input type="hidden" name="recipient" value={supplier.email} />
                                  <input type="hidden" name="savedMessage" value={round.message} />
                                </ActionForm>
                              ) : null}
                              {!channelStatus.whatsapp.configured &&
                              !channelStatus.email.configured ? (
                                <span className="hint" style={{ margin: 0 }}>
                                  Review and send in your own app. Opening a draft shares its text with that app.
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

      <div id="agreement">
      {timing && (isActive || negotiation.status === "pending_approval") && <SourceNote>{timing}</SourceNote>}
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
                  {blocker ? <SourceNote>{blocker}</SourceNote> : user.role === "owner" ? (
                    <AgreementSheet action={submitAgreement} terms={review} />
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

              {blocker ? <SourceNote>{blocker}</SourceNote> : policyPreview.exceedsWalkAway && user.role !== "owner" ? (
                <div className="form-error" role="status" style={{ marginTop: 0 }}>
                  Current landed unit cost ({formatINR(negotiation.currentLandedUnitPaise)})
                  exceeds the walk-away limit ({formatINR(negotiation.maxUnitPaise ?? 0)}).
                  Record a lower offer or ask an owner to approve with an override reason.
                </div>
              ) : (
                <AgreementSheet action={submitAgreement} terms={review} />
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
    </div>
  );
}

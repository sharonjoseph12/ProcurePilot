import { AgreementSheet } from "@/components/agreement-sheet";
import { agreementReview } from "@/lib/agreement-review";
import { ContactSupplier } from "@/components/contact-supplier";
import { PriceTimeline } from "@/components/price-timeline";
import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { startNegotiation, submitAgreement } from "@/app/actions/negotiations";
import { sendChannelMessage } from "@/app/actions/integrations";
import { createPurchaseOrder } from "@/app/actions/orders";
import { draftOutreach, recordOutreachFollowUp, updateOutreach } from "@/app/actions/outreach";
import { createQuote } from "@/app/actions/quotes";
import { setRequirementStatus } from "@/app/actions/requirements";
import { ActionForm } from "@/components/action-form";
import { CopyButton } from "@/components/copy-button";
import { OutreachSupplierField } from "@/components/outreach-supplier-field";
import { QuoteComposer } from "@/components/quote-composer";
import { SupplierEvaluator } from "@/components/supplier-evaluator";
import {
  Badge,
  BenchmarkBar,
  Card,
  Fact,
  Field,
  NegotiationStatusBadge,
  PageHeader,
  PositionBadge,
  SourceNote,
  StatusBadge,
} from "@/components/ui";
import { classifyQuote, computeBenchmark } from "@/lib/benchmark";
import { getChannelStatus } from "@/lib/channels";
import type { RequirementStatus } from "@/lib/db/schema";
import { formatDate, formatDateTime, formatINR, todayIST } from "@/lib/format";
import { offerBlocker } from "@/lib/offer-review";
import { getLlmStatus } from "@/lib/llm";
import { parseCreditDays, type SupplierCandidate } from "@/lib/negotiation";
import {
  getBenchmarkEvidence,
  getNegotiationsForRequirement,
  getOutreachForRequirement,
  getOutreachFollowUpsForRequirement,
  getPurchaseOrderByNegotiation,
  getQuotesForRequirement,
  getRequirement,
  getOrganization,
  getSourcingOrderHistory,
  getSupplierMetrics,
  getSupplierNegotiationHistory,
  getSupplierVerifiedMetrics,
  getSuppliers,
} from "@/lib/queries";
import { requireUser } from "@/lib/session";
import { findSourcingSuppliers } from "@/lib/supplier-sourcing";
import { nextStatuses, REQUIREMENT_STATUS_LABELS } from "@/lib/status";
import {
  canRecordOutreachFollowUp,
  nextOutreachStatuses,
  OUTREACH_CHANNEL_LABELS,
  OUTREACH_STATUS_LABELS,
} from "@/lib/outreach";

export const metadata: Metadata = { title: "Requirement" };

function statusActionLabel(status: RequirementStatus): string {
  if (status === "sourcing") return "Reopen sourcing";
  if (status === "quoted") return "Mark quoted";
  if (status === "negotiating") return "Start negotiating";
  if (status === "approved") return "Approve";
  if (status === "closed") return "Close";
  if (status === "cancelled") return "Cancel";
  return `Move to ${REQUIREMENT_STATUS_LABELS[status].toLowerCase()}`;
}

function confirmFor(status: RequirementStatus): string | undefined {
  if (status === "cancelled") {
    return "Cancel this requirement? Quotes and outreach stay on record.";
  }
  if (status === "closed") return "Close this requirement?";
  return undefined;
}

function gstLabel(rateBp: number): string {
  const percent = rateBp / 100;
  return `${Number.isInteger(percent) ? percent : percent.toFixed(2)}%`;
}

export default async function RequirementPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ supplier?: string | string[]; outreach?: string | string[] }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const requirement = getRequirement(user.orgId, id);
  if (!requirement) notFound();

  const threshold = getOrganization(user.orgId)?.approvalThresholdPaise ?? 0;
  const quotes = getQuotesForRequirement(user.orgId, requirement.id);
  const requirementNegotiations = getNegotiationsForRequirement(
    user.orgId,
    requirement.id,
  );
  const negByQuote = new Map(
    requirementNegotiations.map((item) => [item.quoteId, item]),
  );
  const settledOrPending = requirementNegotiations.find(
    (item) => item.status === "agreed" || item.status === "pending_approval",
  );
  const existingPo =
    settledOrPending?.status === "agreed"
      ? getPurchaseOrderByNegotiation(user.orgId, settledOrPending.id)
      : undefined;
  const outreachRows = getOutreachForRequirement(user.orgId, requirement.id);
  const followUpsByThread = Map.groupBy(
    getOutreachFollowUpsForRequirement(user.orgId, requirement.id),
    (attempt) => attempt.outreachId,
  );
  const suppliers = getSuppliers(user.orgId);
  const contacted = new Set(outreachRows.map((row) => row.supplierId));
  const { supplier, outreach: openOutreach } = await searchParams;
  const supplierSearch = typeof supplier === "string" ? supplier.trim().slice(0, 120) : "";
  const sourcingUrl = `/app/requirements/${requirement.id}#supplier-outreach`;
  const hasAvailableSuppliers = suppliers.some((item) => !contacted.has(item.id));
  const availableSuppliers = user.role === "viewer" || !hasAvailableSuppliers
    ? []
    : findSourcingSuppliers(
        suppliers,
        getSourcingOrderHistory(user.orgId, requirement.productKey),
        contacted,
        requirement.productName,
        supplierSearch,
      ).map(({ id, name, city, state, matchingCategory, orderHistory }) => {
        const evidence = [];
        if (orderHistory) {
          const { count, firstIssuedAt, lastIssuedAt } = orderHistory;
          const first = formatDate(firstIssuedAt);
          const last = formatDate(lastIssuedAt);
          const dates = first === last ? first : `${first} to ${last}`;
          evidence.push(`${count} prior ${count === 1 ? "order" : "orders"} for this product, issued ${dates}`);
        }
        if (matchingCategory) evidence.push(`Recorded category: ${matchingCategory}`);
        if (!evidence.length) evidence.push("No prior orders or matching categories on record");
        const location = [city, state].filter(Boolean).join(", ");
        if (location) evidence.push(location);
        return { id, name, evidence: evidence.join(" · ") };
      });
  const evidence = getBenchmarkEvidence(user.orgId, requirement.productKey, requirement.unit);
  const benchmark = computeBenchmark(evidence);
  const showPositions = benchmark !== null && benchmark.confidence !== "insufficient";
  const channelStatus = getChannelStatus(user.orgId);
  const llmStatus = getLlmStatus();
  const canWrite = user.role !== "viewer";
  const outreachOpen = requirement.status !== "closed" && requirement.status !== "cancelled";
  const requirementOpen =
    requirement.status !== "approved" &&
    requirement.status !== "closed" &&
    requirement.status !== "cancelled";

  const today = todayIST();
  const candidates: SupplierCandidate[] = quotes.map((quote) => {
    const neg = negByQuote.get(quote.id) ?? null;
    const metrics = getSupplierMetrics(user.orgId, quote.supplierId);
    const verified = getSupplierVerifiedMetrics(user.orgId, quote.supplierId);
    const { pastRecords } = getSupplierNegotiationHistory(user.orgId, quote.supplierId);
    const paymentTerms = neg ? neg.currentPaymentTerms : quote.paymentTerms;
    return {
      blocker: offerBlocker(quote, requirement.quantity, today, neg, neg?.latestKind),
      quoteId: quote.id,
      negotiationId: neg?.id ?? null,
      negotiationStatus: neg?.status ?? null,
      supplierId: quote.supplierId,
      supplierName: quote.supplierName,
      supplierVerification: quote.supplierVerification,
      initialLandedUnitPaise: quote.landedUnitPaise,
      effectiveLandedUnitPaise: neg ? neg.currentLandedUnitPaise : quote.landedUnitPaise,
      effectiveLandedTotalPaise: neg ? neg.currentLandedTotalPaise : quote.landedTotalPaise,
      deliveryDays: neg ? neg.currentDeliveryDays : quote.deliveryDays,
      paymentTerms,
      creditDays: neg?.currentCreditDays ?? parseCreditDays(paymentTerms),
      moq: neg ? neg.currentMoq : quote.moq,
      roundCount: neg?.roundCount ?? 0,
      responseRate: metrics.responseRate,
      agreedNegotiationCount: pastRecords.filter((r) => r.status === "agreed").length,
      measuredDeliveries: verified.measuredDeliveries,
      onTimeDeliveryRate: verified.onTimeDeliveryRate,
      inspectedUnits: verified.inspectedUnits,
      defectRateBp: verified.defectRateBp,
    };
  });

  return (
    <div className="app-page">
      <div>
        <Link className="link-button" href="/app/requirements">
          ← All requirements
        </Link>
      </div>

      <PageHeader
        eyebrow="Requirement"
        title={requirement.title}
        description={requirement.specs || undefined}
        actions={canWrite ? (
          <>
            <Link className="btn btn-ghost" href={`/app/requirements/${requirement.id}/edit`}>
              Edit
            </Link>
            {nextStatuses(requirement.status).map((status) => (
              <ActionForm
                key={status}
                action={setRequirementStatus}
                submitLabel={statusActionLabel(status)}
                submitClassName={`btn btn-sm ${
                  status === "cancelled" || status === "closed" ? "btn-ghost" : ""
                }`}
                confirmSubmit={confirmFor(status)}
                inline
              >
                <input type="hidden" name="id" value={requirement.id} />
                <input type="hidden" name="status" value={status} />
              </ActionForm>
            ))}
          </>
        ) : undefined}
      />

      <Card className="card-tight">
        <div className="grid-3">
          <Fact label="Status">
            <StatusBadge status={requirement.status} />
          </Fact>
          <Fact label="Quantity">
            {requirement.quantity.toLocaleString("en-IN")} {requirement.unit}
          </Fact>
          <Fact label="Target price">
            {requirement.targetUnitPaise ? formatINR(requirement.targetUnitPaise) : "Not set"}
          </Fact>
          <Fact label="Maximum price">
            {requirement.maxUnitPaise ? formatINR(requirement.maxUnitPaise) : "Not set"}
          </Fact>
          <Fact label="Delivery by">{formatDate(requirement.deliveryBy)}</Fact>
          <Fact label="Delivery location">{requirement.deliveryLocation || "Not set"}</Fact>
        </div>
      </Card>

      {settledOrPending ? (
        <section className="card card-tight" style={{ background: "var(--wash)" }}>
          <div className="spread">
            <div className="stack-sm" style={{ gap: "0.2rem" }}>
              <div className="row">
                <NegotiationStatusBadge status={settledOrPending.status} />
                <strong>{settledOrPending.supplierName}</strong>
              </div>
              <p className="meta">
                {settledOrPending.status === "agreed"
                  ? `Approved agreement at ${formatINR(settledOrPending.currentLandedUnitPaise)}/${requirement.unit} (${formatINR(settledOrPending.currentLandedTotalPaise)} total).`
                  : `Submitted for owner approval at ${formatINR(settledOrPending.currentLandedUnitPaise)}/${requirement.unit} (${formatINR(settledOrPending.currentLandedTotalPaise)} total).`}
              </p>
            </div>
            <div className="row">
              <Link
                className="btn btn-ghost btn-sm"
                href={`/app/negotiations/${settledOrPending.id}`}
              >
                {settledOrPending.status === "pending_approval"
                  ? "Review approval"
                  : "View agreement"}
              </Link>
              {settledOrPending.status === "agreed" ? (
                existingPo ? (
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
                    <input
                      type="hidden"
                      name="negotiationId"
                      value={settledOrPending.id}
                    />
                  </ActionForm>
                ) : null
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      {benchmark ? (
        <Card title="Price memory" description={`Landed price per ${requirement.unit} for ${requirement.productName} in this workspace.`}>
            <div className="spread">
              <div>
                <p className="meta">{showPositions ? "Middle 50% of prices" : "Observed prices"}</p>
                <p style={{ fontSize: "1.5rem", fontFamily: "var(--font-serif-stack)" }}>
                  {showPositions ? `${formatINR(benchmark.p25)} – ${formatINR(benchmark.p75)}` : benchmark.min === benchmark.max ? formatINR(benchmark.min) : `${formatINR(benchmark.min)} – ${formatINR(benchmark.max)}`}
                </p>
              </div>
              <div className="row">
                <Badge
                  tone={
                    benchmark.confidence === "high"
                      ? "solid"
                      : benchmark.confidence === "medium"
                        ? "muted"
                        : "outline"
                  }
                >
                  {benchmark.confidence === "insufficient"
                    ? "Insufficient evidence"
                    : `${benchmark.confidence} confidence`}
                </Badge>
                <Badge tone="outline">
                  {benchmark.count} observation{benchmark.count === 1 ? "" : "s"}
                </Badge>
              </div>
            </div>

            {showPositions && <BenchmarkBar
              benchmark={benchmark}
              quotes={quotes.map((quote) => ({
                unitPaise: quote.landedUnitPaise,
                label: quote.supplierName,
              }))}
            />}
            <PriceTimeline evidence={evidence} />
            <div className="grid-4">
              <Fact label="Minimum">{formatINR(benchmark.min)}</Fact>
              <Fact label="Median">{formatINR(benchmark.median)}</Fact>
              <Fact label="Maximum">{formatINR(benchmark.max)}</Fact>
              <Fact label="Observed">
                {benchmark.firstDate
                  ? formatDate(benchmark.firstDate) === formatDate(benchmark.lastDate)
                    ? formatDate(benchmark.firstDate)
                    : `${formatDate(benchmark.firstDate)} – ${formatDate(benchmark.lastDate)}`
                  : "—"}
              </Fact>
            </div>

            <SourceNote>
              {benchmark.confidence === "insufficient"
                ? `Only ${benchmark.count} observation${benchmark.count === 1 ? "" : "s"}. A typical range needs at least three observations.`
                : "Based on workspace quotes, issued orders and imported prices for this product and unit."}
            </SourceNote>
        </Card>
      ) : null}

      {quotes.length > 0 ? (
        <SupplierEvaluator
          candidates={candidates}
          benchmark={benchmark}
          unit={requirement.unit}
        />
      ) : null}

      <section className="stack" id="quotes">
        <div className="spread">
          <h2 style={{ fontSize: "1.35rem" }}>Quotes</h2>
          <span className="meta">
            {quotes.length ? `${quotes.length} original quotes by unit cost` : "No quotes yet"}
          </span>
        </div>

        {quotes.length > 0 ? (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Supplier</th>
                    <th>Unit price</th>
                    <th>GST</th>
                    <th>Freight</th>
                    <th>Landed / unit</th>
                    <th>Landed total</th>
                    <th>Delivery</th>
                    {showPositions ? <th>Vs range</th> : null}
                    <th>Negotiation</th>
                  </tr>
                </thead>
                <tbody>
                  {quotes.map((quote, index) => {
                    const neg = negByQuote.get(quote.id);
                    return (
                      <tr key={quote.id}>
                        <td className="num">{index + 1}</td>
                        <td>
                          <Link className="link" href={`/app/suppliers/${quote.supplierId}`}>
                            {quote.supplierName}
                          </Link>
                          <div className="row" style={{ gap: "0.35rem", marginTop: "0.2rem" }}>
                            <span className="meta">
                              {quote.supplierVerification === "verified" ? "Verified" : "Unverified"}
                            </span>
                          </div>
                        </td>
                        <td className="num">{formatINR(quote.unitPricePaise)}</td>
                        <td className="num">
                          {formatINR(quote.gstPaise)}
                          <div className="meta">
                            {gstLabel(quote.gstRateBp)} {quote.gstIncluded ? "incl." : "extra"}
                          </div>
                        </td>
                        <td className="num">{formatINR(quote.transportPaise)}</td>
                        <td className="num">
                          <strong>{formatINR(quote.landedUnitPaise)}</strong>
                          <div className="meta">per {requirement.unit}</div>
                        </td>
                        <td className="num">{formatINR(quote.landedTotalPaise)}</td>
                        <td className="num">
                          {quote.deliveryDays ? `${quote.deliveryDays} days` : "—"}
                        </td>
                        {showPositions && benchmark ? (
                          <td>
                            <PositionBadge
                              position={classifyQuote(quote.landedUnitPaise, benchmark)}
                            />
                          </td>
                        ) : null}
                        <td>
                          {neg ? (
                            <div className="stack-sm" style={{ gap: "0.35rem" }}>
                              <NegotiationStatusBadge status={neg.status} />
                              {neg.currentLandedUnitPaise !== quote.landedUnitPaise ? (
                                <div className="meta mono">
                                  {neg.currentActor === "buyer" ? "Buyer proposal" : "Latest round"} {formatINR(neg.currentLandedUnitPaise)}
                                </div>
                              ) : null}
                              <Link
                                className="link-button"
                                href={`/app/negotiations/${neg.id}`}
                              >
                                Open negotiation
                              </Link>
                            </div>
                          ) : canWrite && requirementOpen ? (
                            <div className="stack-sm" style={{ gap: "0.35rem" }}>
                              <ActionForm
                                action={startNegotiation}
                                submitLabel="Negotiate"
                                submitClassName="btn btn-sm"
                                inline
                              >
                                <input type="hidden" name="quoteId" value={quote.id} />
                              </ActionForm>
                              {candidates[index]?.blocker ? (
                                <span className="meta">{candidates[index]?.blocker}</span>
                              ) : !settledOrPending ? (
                                <AgreementSheet action={submitAgreement}
                                  terms={agreementReview(requirement, quote, null, threshold, user.role, quote.supplierName)} />
                              ) : null}
                            </div>
                          ) : (
                            <span className="meta">No negotiation</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="stack-sm">
              {quotes.map((quote) => (
                <details className="disclosure" key={`source-${quote.id}`}>
                  <summary>
                    <span>
                      {quote.supplierName} — source, terms, and assumptions
                    </span>
                  </summary>
                  <div className="stack-sm">
                    <div className="grid-2">
                      <Fact label="Payment terms">{quote.paymentTerms || "Not stated"}</Fact>
                      <Fact label="MOQ">
                        {quote.moq ? quote.moq.toLocaleString("en-IN") : "Not stated"}
                      </Fact>
                      <Fact label="Valid until">{formatDate(quote.validity)}</Fact>
                      <Fact label="Specification note">
                        {quote.specsNote || "None"}
                      </Fact>
                      <Fact label="Packaging">
                        {formatINR(quote.packagingPaise)}
                      </Fact>
                      <Fact label="Other charges">{formatINR(quote.otherPaise)}</Fact>
                    </div>
                    {quote.rawText ? (
                      <div>
                        <p className="label">Source message</p>
                        <pre
                          style={{
                            whiteSpace: "pre-wrap",
                            margin: 0,
                            padding: "0.75rem",
                            background: "var(--wash)",
                            borderRadius: "10px",
                            fontSize: "0.82rem",
                            fontFamily: "var(--font-sans-stack)",
                          }}
                        >
                          {quote.rawText}
                        </pre>
                      </div>
                    ) : (
                      <p className="meta">No source message was stored for this quote.</p>
                    )}
                  </div>
                </details>
              ))}
            </div>
          </>
        ) : null}

        {canWrite && suppliers.length > 0 ? (
          <details className="disclosure">
            <summary>Add a quote</summary>
            <QuoteComposer
              voiceEnabled={process.env.LOCAL_AI === "true"}
              action={createQuote}
              requirementId={requirement.id}
              quantity={requirement.quantity}
              unit={requirement.unit}
              suppliers={suppliers.map((supplier) => ({
                id: supplier.id,
                name: supplier.name,
              }))}
              llmConfigured={llmStatus.configured}
              llmProvider={llmStatus.provider}
            />
          </details>
        ) : null}
      </section>

      <Card
        title="Supplier outreach"
        description="Save edits before opening a draft. If you send it yourself, update its status to Sent."
        actions={<Link className="btn btn-ghost btn-sm" href={`/app/inbox?view=conversations&requirement=${requirement.id}`}>View conversations</Link>}
      >
        <div className="stack" id="supplier-outreach">
          {outreachRows.length === 0 && suppliers.length > 0 ? (
            <p className="meta">No supplier has been contacted for this requirement yet.</p>
          ) : (
            outreachRows.map((row) => (
              <details className="disclosure" id={`thread-${row.id}`} key={row.id} open={openOutreach === row.id || undefined}>
                <summary>
                  <span>
                    {row.supplierName}{" "}
                    <Badge
                      tone={
                        row.status === "responded"
                          ? "solid"
                          : row.status === "sent"
                            ? "muted"
                            : "outline"
                      }
                    >
                      {OUTREACH_STATUS_LABELS[row.status]}
                    </Badge>
                  </span>
                  <span className="meta">
                    {OUTREACH_CHANNEL_LABELS[row.channel]} · {formatDateTime(row.createdAt)}
                  </span>
                </summary>
                <div className="stack-sm">
                  <div className="row" style={{ flexWrap: "wrap" }}>
                    <CopyButton text={row.message} />
                    {canWrite && outreachOpen && row.status === "drafted" && (
                      <ContactSupplier channel={row.channel} supplierId={row.supplierId}
                        address={row.channel === "email" ? row.supplierEmail : row.supplierPhone}
                        message={row.message} subject={`Quotation request — ${requirement.productName}`} />
                    )}
                    {canWrite && outreachOpen && row.status === "drafted" && row.channel === "whatsapp" ? (
                      channelStatus.whatsapp.configured ? (
                        <ActionForm
                          action={sendChannelMessage}
                          submitLabel="Send via WhatsApp"
                          confirmSubmit={`Send the saved request to ${row.supplierName} via WhatsApp now?`}
                          submitClassName="btn btn-ghost btn-sm"
                          inline
                        >
                          <input type="hidden" name="entityType" value="outreach" />
                          <input type="hidden" name="entityId" value={row.id} />
                          <input type="hidden" name="channel" value="whatsapp" />
                          <input type="hidden" name="recipient" value={row.supplierPhone} />
                          <input type="hidden" name="savedMessage" value={row.message} />
                        </ActionForm>
                      ) : (
                        <span className="hint" style={{ margin: 0 }}>
                          Connect Meta or WaCRM in Settings to send WhatsApp messages.
                        </span>
                      )
                    ) : null}
                    {canWrite && outreachOpen && row.status === "drafted" && row.channel === "email" ? (
                      channelStatus.email.configured ? (
                        <ActionForm
                          action={sendChannelMessage}
                          submitLabel="Send via Email"
                          confirmSubmit={`Send the saved request to ${row.supplierName} via Email now?`}
                          submitClassName="btn btn-ghost btn-sm"
                          inline
                        >
                          <input type="hidden" name="entityType" value="outreach" />
                          <input type="hidden" name="entityId" value={row.id} />
                          <input type="hidden" name="channel" value="email" />
                          <input type="hidden" name="recipient" value={row.supplierEmail} />
                          <input type="hidden" name="savedMessage" value={row.message} />
                        </ActionForm>
                      ) : (
                        <span className="hint" style={{ margin: 0 }}>
                          Email send unavailable until Resend credentials are configured.
                        </span>
                      )
                    ) : null}
                    <span className="meta">
                      Sent {formatDateTime(row.sentAt)} · Responded{" "}
                      {formatDateTime(row.respondedAt)}
                    </span>
                  </div>
                  {canWrite ? (
                    <ActionForm action={updateOutreach} submitLabel="Save status">
                      <input type="hidden" name="id" value={row.id} />
                      <Field label="Message" htmlFor={`message-${row.id}`}>
                        <textarea
                          className="textarea"
                          id={`message-${row.id}`}
                          name="message"
                          defaultValue={row.message}
                          readOnly={row.status !== "drafted"}
                          rows={5}
                        />
                      </Field>
                      <Field
                        label="Status"
                        htmlFor={`status-${row.id}`}
                        hint={
                          row.status === "drafted"
                            ? "Mark sent after you copy the message into your channel."
                            : "Messages are locked after sending to preserve the evidence trail."
                        }
                      >
                        <select
                          className="select"
                          id={`status-${row.id}`}
                          name="status"
                          defaultValue={row.status}
                        >
                          {nextOutreachStatuses(row.status).map((status) => (
                            <option key={status} value={status}>
                              {OUTREACH_STATUS_LABELS[status]}
                            </option>
                          ))}
                        </select>
                      </Field>
                    </ActionForm>
                  ) : (
                    <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{row.message}</p>
                  )}
                  {followUpsByThread.has(row.id) ? (
                    <section className="stack-sm" aria-labelledby={`follow-ups-${row.id}`}>
                      <h3 id={`follow-ups-${row.id}`}>Follow-up history</h3>
                      <ol className="stack-sm">
                        {followUpsByThread.get(row.id)?.map((attempt) => (
                          <li key={attempt.id}>
                            <strong>{OUTREACH_CHANNEL_LABELS[attempt.channel]}</strong>
                            <div className="meta">
                              Recorded by {attempt.recorderName} · {formatDateTime(attempt.createdAt)}
                            </div>
                            {attempt.notes ? (
                              <p style={{ overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>{attempt.notes}</p>
                            ) : null}
                          </li>
                        ))}
                      </ol>
                    </section>
                  ) : null}
                  {canWrite && canRecordOutreachFollowUp(row.status, requirement.status) ? (
                    <details className="disclosure">
                      <summary>Log a follow-up</summary>
                      <ActionForm action={recordOutreachFollowUp} submitLabel="Record follow-up" className="stack-sm">
                        <input type="hidden" name="outreachId" value={row.id} />
                        <input type="hidden" name="submissionId" value={randomUUID()} />
                        <p className="meta">Record a call or message you’ve already made.</p>
                        <Field label="Contact channel" htmlFor={`follow-up-channel-${row.id}`} required>
                          <select
                            id={`follow-up-channel-${row.id}`}
                            name="channel"
                            className="select"
                            defaultValue={row.channel}
                            required
                          >
                            {Object.entries(OUTREACH_CHANNEL_LABELS).map(([channel, label]) => (
                              <option key={channel} value={channel}>{label}</option>
                            ))}
                          </select>
                        </Field>
                        <Field label="Notes (optional)" htmlFor={`follow-up-notes-${row.id}`}>
                          <textarea id={`follow-up-notes-${row.id}`} name="notes" className="textarea" rows={3} maxLength={500} />
                        </Field>
                      </ActionForm>
                    </details>
                  ) : null}
                </div>
              </details>
            ))
          )}

          {canWrite && outreachOpen && (suppliers.length === 0 ? (
            <p className="meta">
              Add a supplier to draft outreach.{" "}
              <Link className="link" href="/app/suppliers/new">
                Add supplier
              </Link>
            </p>
          ) : !hasAvailableSuppliers ? (
            <p className="meta">
              Every supplier in your directory already has an outreach thread for this
              requirement.
            </p>
          ) : (
            <div className="stack-sm">
              <form action={sourcingUrl} method="get" className="stack-sm">
                <Field label="Search suppliers" htmlFor="supplier-search">
                  <input
                    className="input"
                    id="supplier-search"
                    name="supplier"
                    type="search"
                    maxLength={120}
                    defaultValue={supplierSearch}
                    placeholder="Name, category, city or state"
                  />
                </Field>
                <div className="row">
                  <button className="btn btn-ghost btn-sm" type="submit">Search</button>
                  {supplierSearch ? <Link className="link-button" href={sourcingUrl}>Clear search</Link> : null}
                </div>
              </form>
              {availableSuppliers.length === 0 ? (
                <p className="meta">No eligible suppliers match this search.</p>
              ) : (
                <ActionForm action={draftOutreach} submitLabel="Prepare drafts" className="stack-sm">
                  <input type="hidden" name="requirementId" value={requirement.id} />
                  <div className="field-grid">
                    <OutreachSupplierField key={supplierSearch} options={availableSuppliers} />
                    <Field label="Channel" htmlFor="channel" required>
                      <select className="select" id="channel" name="channel" defaultValue="whatsapp">
                        <option value="whatsapp">WhatsApp</option>
                        <option value="email">Email</option>
                        <option value="phone">Phone</option>
                      </select>
                    </Field>
                  </div>
                </ActionForm>
              )}
            </div>
          ))}
        </div>
      </Card>

      <details className="disclosure">
        <summary>Specifications and original request</summary>
        <div className="grid-2">
          <Fact label="Product">{requirement.productName}</Fact>
          <Fact label="Specifications">{requirement.specs || "Not specified"}</Fact>
          <Fact label="Quality requirements">
            {requirement.qualityNotes || "Not specified"}
          </Fact>
          <Fact label="Created">{formatDateTime(requirement.createdAt)}</Fact>
          <Fact label="Product key">
            <span className="mono">{requirement.productKey}</span>
          </Fact>
        </div>
        {requirement.rawText ? (
          <div style={{ marginTop: "1rem" }}>
            <p className="label">Original requirement</p>
            <pre
              style={{
                whiteSpace: "pre-wrap",
                margin: 0,
                padding: "0.75rem",
                background: "var(--wash)",
                borderRadius: "10px",
                fontSize: "0.82rem",
                fontFamily: "var(--font-sans-stack)",
              }}
            >
              {requirement.rawText}
            </pre>
          </div>
        ) : null}
      </details>
    </div>
  );
}

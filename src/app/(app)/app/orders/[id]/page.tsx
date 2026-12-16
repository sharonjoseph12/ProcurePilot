import { billingCheck, clarification } from "@/lib/buyer-outcomes";
import { ContactSupplier } from "@/components/contact-supplier";
import { ValueChart } from "@/components/value-chart";
import { savingsReceipt } from "@/lib/evidence";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  advancePurchaseOrderStatus,
  recordDelivery,
  recordInspection,
  recordInvoice,
  resolveReconciliation,
  updatePurchaseOrderDetails,
} from "@/app/actions/orders";
import { ActionForm } from "@/components/action-form";
import { CopyButton } from "@/components/copy-button";
import { InvoiceComposer } from "@/components/invoice-composer";
import { PrintButton } from "@/components/print-button";
import {
  Badge,
  Card,
  EmptyState,
  Fact,
  Field,
  PageHeader,
  PoStatusBadge,
  ReconciliationStatusBadge,
  SourceNote,
} from "@/components/ui";
import { formatDate, formatDateTime, formatINR, todayIST } from "@/lib/format";
import { getLlmStatus } from "@/lib/llm";
import {
  buildDelaySuggestions,
  reconcilePurchaseOrder,
} from "@/lib/purchase";
import { getPurchaseOrderDetail } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Purchase order" };

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const detail = getPurchaseOrderDetail(user.orgId, id);
  if (!detail) notFound();

  const {
    po,
    org,
    supplier,
    requirement,
    deliveries,
    inspections,
    invoices,
    reconciliationRow,
    alternativeQuotesCount,
    approvedByName,
    resolvedByName,
  } = detail;

  const summary = reconcilePurchaseOrder({
    poQuantity: po.quantity,
    poTotalPaise: po.totalPaise,
    poStatus: po.status,
    promisedDeliveryDate: po.promisedDeliveryDate,
    deliveries,
    inspections,
    invoices,
    alreadyResolved: reconciliationRow?.status === "resolved",
  });

  const original = detail.original;
  const receipt = original && po.status !== "cancelled" ? savingsReceipt(original.total, po.status, summary) : null;
  const check = po.status !== "cancelled" ? billingCheck(summary) : null;
  const question = check && user.role !== "viewer"
    ? clarification(po.poNumber, po.unit, invoices.map(inv => inv.invoiceNumber), summary)
    : null;
  const today = todayIST();
  const isOverdue =
    Boolean(po.promisedDeliveryDate && po.promisedDeliveryDate < today) &&
    po.status !== "completed" &&
    po.status !== "cancelled" &&
    summary.receivedQuantity < po.quantity;
  const hasDelay =
    isOverdue ||
    deliveries.some(
      (d) =>
        d.delayReported ||
        Boolean(
          po.promisedDeliveryDate &&
            d.receivedQuantity > 0 &&
            d.actualDeliveryDate > po.promisedDeliveryDate,
        ),
    );
  const delaySuggestions = hasDelay
    ? buildDelaySuggestions({
        outstandingQuantity: summary.outstandingQuantity,
        unit: po.unit,
        alternativeQuotesCount,
        promisedDeliveryDate: po.promisedDeliveryDate,
      })
    : [];

  const canWrite = user.role !== "viewer";
  const threshold = org?.approvalThresholdPaise ?? 0;
  const needsOwnerApproval = threshold > 0 && po.totalPaise >= threshold;
  const canRecordOps =
    canWrite &&
    (po.status === "sent" ||
      po.status === "acknowledged" ||
      po.status === "partially_delivered");
  const canInspectOrInvoice =
    canWrite &&
    po.status !== "draft" &&
    po.status !== "awaiting_approval" &&
    po.status !== "cancelled";

  const poTextSummary = [
    `PURCHASE ORDER ${po.poNumber}`,
    `Buyer: ${org?.name ?? user.orgName}${org?.gstin ? ` (GSTIN: ${org.gstin})` : ""}`,
    `Supplier: ${supplier.name}${supplier.gstin ? ` (GSTIN: ${supplier.gstin})` : ""}`,
    `Item: ${po.productName}${po.specs ? ` — ${po.specs}` : ""}`,
    `Quantity: ${po.quantity.toLocaleString("en-IN")} ${po.unit}`,
    `Agreed unit price: ${formatINR(po.unitPricePaise)} (${(po.gstRateBp / 100).toFixed(2).replace(/\.00$/, "")}% GST ${po.gstIncluded ? "incl." : "extra"})`,
    `Freight/Packaging/Other: ${formatINR(po.transportPaise + po.packagingPaise + po.otherPaise)}`,
    `PO Total: ${formatINR(po.totalPaise)} (${formatINR(po.landedUnitPaise)}/${po.unit} landed)`,
    `Payment terms: ${po.paymentTerms || "Standard"}`,
    `Promised delivery: ${formatDate(po.promisedDeliveryDate)}${po.deliveryLocation ? ` at ${po.deliveryLocation}` : ""}`,
    po.qualityTerms ? `Quality terms: ${po.qualityTerms}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <div className="app-page">
      <div className="row no-print">
        <Link className="link-button" href="/app/orders">
          ← All orders
        </Link>
        <span className="meta">·</span>
        <Link className="link-button" href={`/app/requirements/${requirement.id}`}>
          Requirement
        </Link>
        <span className="meta">·</span>
        <Link className="link-button" href={`/app/negotiations/${po.negotiationId}`}>
          Negotiation
        </Link>
      </div>

      <PageHeader
        eyebrow="Purchase order"
        title={`${po.poNumber} · ${supplier.name}`}
        description={`${po.quantity.toLocaleString("en-IN")} ${po.unit} of ${po.productName}${
          po.specs ? ` · ${po.specs}` : ""
        }`}
        actions={
          <div className="row">
            <PoStatusBadge status={po.status} />
            <ReconciliationStatusBadge status={summary.status} />
            <CopyButton text={poTextSummary} />
            <PrintButton />
          </div>
        }
      />

      {canWrite && po.status !== "completed" && po.status !== "cancelled" ? (
        <section className="card card-tight no-print" style={{ background: "var(--wash)" }}>
          <div className="spread">
            <div className="stack-sm" style={{ gap: "0.2rem" }}>
              <span className="eyebrow">Order workflow</span>
              <p className="meta">
                {po.status === "draft"
                  ? needsOwnerApproval && user.role !== "owner"
                    ? `Total (${formatINR(po.totalPaise)}) is at or above the ${formatINR(threshold)} threshold; issuing sends it for owner approval.`
                    : "Review schedule and delivery details, then issue the PO."
                  : po.status === "awaiting_approval"
                    ? "Awaiting owner approval before issuance."
                    : po.status === "sent"
                      ? "PO issued. Mark acknowledged when the supplier confirms, or record receipts."
                      : po.status === "acknowledged"
                        ? "Acknowledged by supplier. Record deliveries, inspections, and invoices below."
                        : "Partial delivery recorded. Complete once deliveries and reconciliation are settled."}
              </p>
            </div>
            <div className="row">
              {po.status === "draft" ? (
                <ActionForm
                  action={advancePurchaseOrderStatus}
                  submitLabel={
                    needsOwnerApproval && user.role !== "owner"
                      ? "Submit PO for approval"
                      : "Issue PO"
                  }
                  submitClassName="btn btn-sm"
                  inline
                >
                  <input type="hidden" name="poId" value={po.id} />
                  <input type="hidden" name="action" value="issue" />
                </ActionForm>
              ) : null}
              {po.status === "awaiting_approval" && user.role === "owner" ? (
                <ActionForm
                  action={advancePurchaseOrderStatus}
                  submitLabel="Approve & issue PO"
                  submitClassName="btn btn-sm"
                  inline
                >
                  <input type="hidden" name="poId" value={po.id} />
                  <input type="hidden" name="action" value="approve" />
                </ActionForm>
              ) : null}
              {po.status === "sent" ? (
                <ActionForm
                  action={advancePurchaseOrderStatus}
                  submitLabel="Mark acknowledged"
                  submitClassName="btn btn-sm"
                  inline
                >
                  <input type="hidden" name="poId" value={po.id} />
                  <input type="hidden" name="action" value="acknowledge" />
                </ActionForm>
              ) : null}
              {(po.status === "sent" ||
                po.status === "acknowledged" ||
                po.status === "partially_delivered") &&
              summary.receivedQuantity > 0 ? (
                <ActionForm
                  action={advancePurchaseOrderStatus}
                  submitLabel="Complete PO"
                  submitClassName="btn btn-sm"
                  inline
                >
                  <input type="hidden" name="poId" value={po.id} />
                  <input type="hidden" name="action" value="complete" />
                </ActionForm>
              ) : null}
              {(po.status === "draft" ||
                po.status === "awaiting_approval" ||
                user.role === "owner") ? (
                <ActionForm
                  action={advancePurchaseOrderStatus}
                  submitLabel="Cancel PO"
                  submitClassName="btn btn-ghost btn-sm"
                  confirmSubmit="Cancel this purchase order?"
                  inline
                >
                  <input type="hidden" name="poId" value={po.id} />
                  <input type="hidden" name="action" value="cancel" />
                </ActionForm>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      <Card title="Purchase order terms">
        <div className="grid-4">
          <Fact label="Buyer">{org?.name ?? user.orgName}</Fact>
          <Fact label="Buyer GSTIN">{org?.gstin || "Not set"}</Fact>
          <Fact label="Supplier">
            <Link className="link" href={`/app/suppliers/${supplier.id}`}>
              {supplier.name}
            </Link>
          </Fact>
          <Fact label="Supplier GSTIN">{supplier.gstin || "Not recorded"}</Fact>

          <Fact label="Unit price">{formatINR(po.unitPricePaise)}</Fact>
          <Fact label="GST">
            {formatINR(po.gstPaise)} ({(po.gstRateBp / 100).toFixed(2).replace(/\.00$/, "")}%{" "}
            {po.gstIncluded ? "incl." : "extra"})
          </Fact>
          <Fact label="Freight / extras">
            {formatINR(po.transportPaise + po.packagingPaise + po.otherPaise)}
          </Fact>
          <Fact label="PO total">
            <strong>{formatINR(po.totalPaise)}</strong> ({formatINR(po.landedUnitPaise)}/
            {po.unit})
          </Fact>

          <Fact label="Promised delivery">{formatDate(po.promisedDeliveryDate)}</Fact>
          <Fact label="Location">{po.deliveryLocation || "Not set"}</Fact>
          <Fact label="Payment terms">{po.paymentTerms || "Not stated"}</Fact>
          <Fact label="Approved / Issued">
            {approvedByName
              ? `${approvedByName} · ${formatDateTime(po.issuedAt ?? po.approvedAt)}`
              : "Not yet issued"}
          </Fact>
        </div>

        {po.qualityTerms ? (
          <p className="meta" style={{ marginTop: "0.75rem" }}>
            Quality requirements: {po.qualityTerms}
          </p>
        ) : null}

        {canWrite && (po.status === "draft" || po.status === "awaiting_approval") ? (
          <details className="disclosure" style={{ marginTop: "1rem" }}>
            <summary>Edit schedule, delivery address, or notes</summary>
            <ActionForm action={updatePurchaseOrderDetails} submitLabel="Save PO details">
              <input type="hidden" name="poId" value={po.id} />
              <div className="field-grid">
                <Field label="Promised delivery date" htmlFor="promisedDeliveryDate">
                  <input
                    className="input"
                    id="promisedDeliveryDate"
                    name="promisedDeliveryDate"
                    type="date"
                    defaultValue={po.promisedDeliveryDate ?? ""}
                  />
                </Field>
                <Field label="Delivery location" htmlFor="deliveryLocation">
                  <input
                    className="input"
                    id="deliveryLocation"
                    name="deliveryLocation"
                    defaultValue={po.deliveryLocation}
                  />
                </Field>
                <Field label="PO notes" htmlFor="notes" full>
                  <textarea
                    className="textarea"
                    id="notes"
                    name="notes"
                    rows={2}
                    defaultValue={po.notes}
                  />
                </Field>
              </div>
            </ActionForm>
          </details>
        ) : po.notes ? (
          <p className="meta" style={{ marginTop: "0.5rem" }}>
            Notes: {po.notes}
          </p>
        ) : null}
      </Card>

      {receipt && original && (
        <section className="savings-receipt" id="savings-receipt"><Card title="Savings receipt" actions={<Badge tone={receipt.actual === null ? "outline" : "solid"}>
          {receipt.actual === null ? "Projected" : "Verified against invoices"}
        </Badge>}>
          <div className="stack">
            <p className="meta">{po.poNumber} · {supplier.name} · {po.quantity} {po.unit} · Quote dated {formatDate(original.createdAt)}</p>
            <ValueChart label="Quote to invoice amounts" rows={[
              { label: "Original quote", paise: original.total },
              { label: "Agreed order", paise: po.totalPaise },
              ...(invoices.length ? [{ label: summary.invoicedQuantity === po.quantity ? "Invoiced" : "Billed to date", paise: summary.invoicedTotalPaise }] : []),
            ]} />
            {receipt.perAccepted !== null && <p className="meta">{formatINR(receipt.perAccepted)} per accepted {po.unit}</p>}
            <div className="card-muted stack-sm">
              <strong>{receipt.actual === null ? "Projected" : "Verified"} {(receipt.actual ?? receipt.projected) < 0 ? "extra cost" : "savings"} · {formatINR(Math.abs(receipt.actual ?? receipt.projected))}</strong>
              {receipt.variance !== null && <span>Invoice minus PO · {formatINR(receipt.variance)}</span>}
              {receipt.actual === null
                ? <span className="meta">Verification needs a completed order with matching received, inspected, accepted and billed quantities and no unresolved cost difference.</span>
                : <span className="meta">Original quote less billed total across {invoices.length} invoice(s). This checks recorded invoices, not bank payments.</span>}
            </div>
            <div className="row"><Link className="link" href={`/app/negotiations/${po.negotiationId}`}>Review agreement</Link>
              <PrintButton receipt label="Print savings receipt" /></div>
          </div>
        </Card></section>
      )}

      {check && (
        <section id="billing-review" className="card stack billing-review">
          <div>
            <p className="eyebrow">Invoice review · {po.poNumber}</p>
            <h2>{formatINR(check.amount)} to check</h2>
            <p className="meta">{check.label}. Confirm any agreed charges before requesting a correction.</p>
          </div>
          <ValueChart label="Invoice comparison" rows={[
            { label: "Billed to date", paise: summary.invoicedTotalPaise },
            { label: summary.overbilledPaise > 0 ? "Order total" : "Accepted value estimate", paise: check.basis },
          ]} />
          {summary.overbilledPaise === 0 && (
            <p className="meta">
              {summary.acceptedQuantity.toLocaleString("en-IN")} of {po.quantity.toLocaleString("en-IN")} {po.unit} accepted.
              The estimate prorates the full order total, including freight. Fixed charges may differ.
            </p>
          )}
          {question && <details className="disclosure">
            <summary>Ask {supplier.name} about the difference</summary>
            <div className="stack-sm">
              <p>{question}</p>
              <p className="meta">Review invoice numbers and edit in your messaging app before sending.</p>
              <div className="row">
                <CopyButton text={question} />
                {(["whatsapp", "email"] as const).map(channel => (
                  <ContactSupplier key={channel} channel={channel} supplierId={supplier.id}
                    address={channel === "email" ? supplier.email : supplier.phone}
                    message={question} subject={"Invoice clarification · " + po.poNumber} />
                ))}
              </div>
            </div>
          </details>}
          <a className="link" href="#reconciliation">Review evidence and record the outcome</a>
        </section>
      )}

      <div id="reconciliation">
      <Card
        title="Four-way reconciliation"
        description="Compares Purchase Order, Goods Received, Quality Inspections, and Supplier Invoices."
        actions={<ReconciliationStatusBadge status={summary.status} />}
      >
        <div className="grid-4" style={{ marginBottom: "1rem" }}>
          <Fact label="Ordered">
            {summary.orderedQuantity.toLocaleString("en-IN")} {po.unit}
          </Fact>
          <Fact label="Received">
            {summary.receivedQuantity.toLocaleString("en-IN")} {po.unit} (
            {summary.outstandingQuantity.toLocaleString("en-IN")} open)
          </Fact>
          <Fact label="Inspected">
            {summary.acceptedQuantity.toLocaleString("en-IN")} accepted ·{" "}
            {summary.defectiveQuantity.toLocaleString("en-IN")} defective
          </Fact>
          <Fact label="Invoiced">
            {summary.invoicedQuantity.toLocaleString("en-IN")} {po.unit} ·{" "}
            {formatINR(summary.invoicedTotalPaise)}
          </Fact>
        </div>

        {summary.flags.length === 0 ? (
          <p className="meta">
            No discrepancies flagged across PO, receipts, inspections, and invoices.
          </p>
        ) : (
          <div className="stack-sm">
            {summary.flags.map((flag) => (
              <div
                key={flag.code}
                className="card card-tight"
                style={{ background: "var(--wash)" }}
              >
                <div className="row">
                  <Badge tone={flag.severity === "discrepancy" ? "solid" : "outline"}>
                    {flag.severity === "discrepancy" ? "Discrepancy" : "Warning"}
                  </Badge>
                  <span className="meta" style={{ color: "var(--ink)" }}>
                    {flag.message}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {summary.status === "resolved" && reconciliationRow ? (
          <SourceNote>
            Resolved by {resolvedByName ?? "User"} on{" "}
            {formatDateTime(reconciliationRow.resolvedAt)}: {reconciliationRow.resolutionNote}
          </SourceNote>
        ) : null}

        {canWrite && reconciliationRow && po.status !== "cancelled" && summary.status === "discrepancy_open" ? (
          <div style={{ marginTop: "1rem" }}>
            <ActionForm action={resolveReconciliation} submitLabel="Resolve discrepancy">
              <input type="hidden" name="reviewedAt" value={reconciliationRow.updatedAt} />
              <input type="hidden" name="reviewedInvoiceTotal" value={summary.invoicedTotalPaise} />
              <input type="hidden" name="poId" value={po.id} />
              <Field
                label="Resolution note"
                htmlFor="resolutionNote"
                hint="Record credit note, replacement agreement, or approved variance before closing PO."
                required
              >
                <input
                  className="input"
                  id="resolutionNote"
                  name="resolutionNote"
                  placeholder="Credit note issued for 50 missing and 37 defective units"
                  required
                />
              </Field>
            </ActionForm>
          </div>
        ) : null}
      </Card>
      </div>

      {delaySuggestions.length > 0 ? (
        <Card
          title="Delivery delay alerts & recovery options"
          description="Triggered because promised delivery passed or a supplier delay was reported."
        >
          <ul style={{ margin: 0, paddingLeft: "1.1rem" }} className="stack-sm">
            {delaySuggestions.map((item) => (
              <li key={item} className="meta">
                {item}
              </li>
            ))}
          </ul>
          {alternativeQuotesCount > 0 ? (
            <div style={{ marginTop: "0.85rem" }}>
              <Link
                className="link"
                href={`/app/requirements/${requirement.id}`}
              >
                Compare {alternativeQuotesCount} alternative quoted supplier
                {alternativeQuotesCount === 1 ? "" : "s"} →
              </Link>
            </div>
          ) : null}
        </Card>
      ) : null}

      <section className="grid-2" style={{ alignItems: "start" }}>
        <Card title="Deliveries & receipts">
          <div className="stack">
            {deliveries.length === 0 ? (
              <EmptyState
                title="No deliveries recorded"
                description="Record partial or full shipments once the PO is sent."
              />
            ) : (
              <div className="table-wrap">
                <table className="table table-compact">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Received</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deliveries.map((del) => (
                      <tr key={del.id}>
                        <td className="num">
                          {formatDate(del.actualDeliveryDate)}
                          {del.revisedDeliveryDate ? (
                            <div className="meta">
                              Revised: {formatDate(del.revisedDeliveryDate)}
                            </div>
                          ) : null}
                        </td>
                        <td className="num">
                          {del.receivedQuantity.toLocaleString("en-IN")} {po.unit}
                          {del.notes ? <div className="meta">{del.notes}</div> : null}
                        </td>
                        <td>
                          <Badge tone={del.delayReported ? "outline" : "muted"}>
                            {del.delayReported ? "Delayed" : del.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {canRecordOps ? (
              <details className="disclosure">
                <summary>Record delivery or report delay</summary>
                <ActionForm action={recordDelivery} submitLabel="Save delivery record">
                  <input type="hidden" name="poId" value={po.id} />
                  <div className="field-grid">
                    <Field
                      label={`Received quantity (${po.unit})`}
                      htmlFor="receivedQuantity"
                      hint="Use 0 if only reporting a supplier delay."
                    >
                      <input
                        className="input"
                        id="receivedQuantity"
                        name="receivedQuantity"
                        inputMode="numeric"
                        defaultValue={String(summary.outstandingQuantity)}
                      />
                    </Field>
                    <Field label="Delivery / report date" htmlFor="actualDeliveryDate" required>
                      <input
                        className="input"
                        id="actualDeliveryDate"
                        name="actualDeliveryDate"
                        type="date"
                        defaultValue={today}
                        required
                      />
                    </Field>
                    <div className="field-full">
                      <label className="checkbox">
                        <input type="checkbox" name="delayReported" />
                        Supplier reported delay / shipment delayed
                      </label>
                    </div>
                    <Field label="Revised promised date" htmlFor="revisedDeliveryDate">
                      <input
                        className="input"
                        id="revisedDeliveryDate"
                        name="revisedDeliveryDate"
                        type="date"
                      />
                    </Field>
                    <Field label="Delivery note" htmlFor="deliveryNotes">
                      <input
                        className="input"
                        id="deliveryNotes"
                        name="notes"
                        placeholder="Challan #, partial lot, or delay reason"
                      />
                    </Field>
                  </div>
                </ActionForm>
              </details>
            ) : null}
          </div>
        </Card>

        <Card title="Quality inspections">
          <div className="stack">
            {inspections.length === 0 ? (
              <EmptyState
                title="No inspections recorded"
                description="Record accepted and defective counts after receiving goods."
              />
            ) : (
              <div className="table-wrap">
                <table className="table table-compact">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Accepted</th>
                      <th>Defective</th>
                      <th>Outcome</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inspections.map((insp) => (
                      <tr key={insp.id}>
                        <td className="num">
                          {formatDate(insp.inspectedAt)}
                          {insp.inspectorName ? (
                            <div className="meta">{insp.inspectorName}</div>
                          ) : null}
                        </td>
                        <td className="num">{insp.acceptedQuantity.toLocaleString("en-IN")}</td>
                        <td className="num">{insp.defectiveQuantity.toLocaleString("en-IN")}</td>
                        <td>
                          <Badge tone={insp.status === "passed" ? "solid" : "outline"}>
                            {insp.status.replace("_", " ")}
                          </Badge>
                          {insp.defectNotes ? (
                            <div className="meta">{insp.defectNotes}</div>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {canInspectOrInvoice ? (
              <details className="disclosure">
                <summary>Record quality inspection</summary>
                <ActionForm action={recordInspection} submitLabel="Save inspection">
                  <input type="hidden" name="poId" value={po.id} />
                  <div className="field-grid">
                    <Field label="Inspected units" htmlFor="inspectedQuantity" required>
                      <input
                        className="input"
                        id="inspectedQuantity"
                        name="inspectedQuantity"
                        inputMode="numeric"
                        defaultValue={
                          summary.receivedQuantity > 0
                            ? String(summary.receivedQuantity)
                            : String(po.quantity)
                        }
                        required
                      />
                    </Field>
                    <Field label="Accepted units" htmlFor="acceptedQuantity" required>
                      <input
                        className="input"
                        id="acceptedQuantity"
                        name="acceptedQuantity"
                        inputMode="numeric"
                        defaultValue={
                          summary.receivedQuantity > 0
                            ? String(summary.receivedQuantity)
                            : String(po.quantity)
                        }
                        required
                      />
                    </Field>
                    <Field label="Defective units" htmlFor="defectiveQuantity">
                      <input
                        className="input"
                        id="defectiveQuantity"
                        name="defectiveQuantity"
                        inputMode="numeric"
                        defaultValue="0"
                      />
                    </Field>
                    <Field label="Inspection date" htmlFor="inspectedAt" required>
                      <input
                        className="input"
                        id="inspectedAt"
                        name="inspectedAt"
                        type="date"
                        defaultValue={today}
                        required
                      />
                    </Field>
                    <Field label="Inspector name" htmlFor="inspectorName">
                      <input className="input" id="inspectorName" name="inspectorName" />
                    </Field>
                    <Field label="Defect notes" htmlFor="defectNotes">
                      <input
                        className="input"
                        id="defectNotes"
                        name="defectNotes"
                        placeholder="Stitching, GSM variance, damage"
                      />
                    </Field>
                  </div>
                </ActionForm>
              </details>
            ) : null}
          </div>
        </Card>
      </section>

      <Card
        title="Supplier invoices"
        description="Duplicate invoice numbers for the same supplier are blocked automatically."
      >
        <div className="stack">
          {invoices.length === 0 ? (
            <EmptyState
              title="No invoices recorded"
              description="Record supplier invoices to verify quantities and billing against receipts."
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Invoice #</th>
                    <th>Date</th>
                    <th>Quantity</th>
                    <th>Unit price</th>
                    <th>Tax</th>
                    <th>Extras</th>
                    <th>Total billed</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td>
                        <strong>{inv.invoiceNumber}</strong>
                        {inv.notes ? <div className="meta">{inv.notes}</div> : null}
                      </td>
                      <td className="num">{formatDate(inv.invoiceDate)}</td>
                      <td className="num">
                        {inv.invoicedQuantity.toLocaleString("en-IN")} {po.unit}
                      </td>
                      <td className="num">{formatINR(inv.invoicedUnitPaise)}</td>
                      <td className="num">{formatINR(inv.invoicedTaxPaise)}</td>
                      <td className="num">{formatINR(inv.invoicedExtrasPaise)}</td>
                      <td className="num">
                        <strong>{formatINR(inv.invoicedTotalPaise)}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {canInspectOrInvoice ? (
            <details className="disclosure">
              <summary>Record supplier invoice</summary>
              <InvoiceComposer
                action={recordInvoice}
                poId={po.id}
                unit={po.unit}
                today={today}
                defaults={{
                  quantity: po.quantity,
                  unitPrice: (po.unitPricePaise / 100).toFixed(2).replace(/\.00$/, ""),
                  tax: po.gstIncluded
                    ? "0"
                    : (po.gstPaise / 100).toFixed(2).replace(/\.00$/, ""),
                  extras: (
                    (po.transportPaise + po.packagingPaise + po.otherPaise) /
                    100
                  )
                    .toFixed(2)
                    .replace(/\.00$/, ""),
                }}
                llmConfigured={getLlmStatus().configured}
                llmProvider={getLlmStatus().provider}
              />
            </details>
          ) : null}
        </div>
      </Card>
    </div>
  );
}

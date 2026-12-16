import { priceMemory } from "@/lib/evidence";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Badge,
  Card,
  EmptyState,
  Fact,
  NegotiationStatusBadge,
  PageHeader,
  PoStatusBadge,
  ReconciliationStatusBadge,
  Stat,
  VerificationBadge,
} from "@/components/ui";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import { buildSupplierNegotiationProfile } from "@/lib/negotiation";
import {
  getSupplier,
  getSupplierMetrics,
  getSupplierNegotiationHistory,
  getSupplierOutreachHistory,
  getSupplierPurchaseOrders,
  getSupplierQuoteHistory,
  getSupplierVerifiedMetrics,
} from "@/lib/queries";
import { requireUser } from "@/lib/session";
import {
  OUTREACH_CHANNEL_LABELS,
  OUTREACH_STATUS_LABELS,
} from "@/lib/outreach";

export const metadata: Metadata = { title: "Supplier" };

export default async function SupplierPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const supplier = getSupplier(user.orgId, id);
  if (!supplier) notFound();

  const metrics = getSupplierMetrics(user.orgId, supplier.id);
  const verified = getSupplierVerifiedMetrics(user.orgId, supplier.id);
  const purchaseOrders = getSupplierPurchaseOrders(user.orgId, supplier.id);
  const quoteHistory = getSupplierQuoteHistory(user.orgId, supplier.id);
  const outreachHistory = getSupplierOutreachHistory(user.orgId, supplier.id);
  const { rows: negotiationHistory, pastRecords } = getSupplierNegotiationHistory(
    user.orgId,
    supplier.id,
  );
  const negotiationProfile = buildSupplierNegotiationProfile(
    pastRecords,
    metrics.quoteCount,
  );

  return (
    <div className="app-page">
      <div>
        <Link className="link-button" href="/app/suppliers">
          ← All suppliers
        </Link>
      </div>

      <PageHeader
        eyebrow="Supplier"
        title={supplier.name}
        description={[
          supplier.contactName,
          [supplier.city, supplier.state].filter(Boolean).join(", "),
          supplier.categories,
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={user.role !== "viewer" ? (
          <Link className="btn btn-ghost" href={`/app/suppliers/${supplier.id}/edit`}>
            Edit supplier
          </Link>
        ) : undefined}
      />

      <div className="row">
        <VerificationBadge verification={supplier.verification} />
        {supplier.gstin ? <Badge tone="outline">GSTIN {supplier.gstin}</Badge> : null}
      </div>

      <section className="grid-4" aria-label="Observed supplier metrics">
        <Stat
          label="Quotes recorded"
          value={metrics.quoteCount}
          hint="Across all requirements"
        />
        <Stat
          label="Average landed unit"
          value={
            metrics.quoteCount > 0 ? formatINR(metrics.averageLandedUnitPaise) : "—"
          }
          hint={metrics.quoteCount > 0 ? "Simple average of stored quotes" : "No quotes yet"}
        />
        <Stat
          label="Response rate"
          value={metrics.responseRate === null ? "—" : `${metrics.responseRate}%`}
          hint={
            metrics.outreachContacted > 0
              ? `${metrics.outreachResponded} of ${metrics.outreachContacted} contacted`
              : "No outreach sent"
          }
        />
        <Stat
          label="Negotiations"
          value={negotiationProfile.totalCount}
          hint={
            negotiationProfile.averageConcessionBp !== null
              ? `${negotiationProfile.agreedCount} agreed · avg ${(
                  negotiationProfile.averageConcessionBp / 100
                ).toFixed(1)}% cut`
              : `${negotiationProfile.agreedCount} agreed · ${purchaseOrders.length} PO${purchaseOrders.length === 1 ? "" : "s"}`
          }
        />
      </section>

      {quoteHistory.length > 0 && <Card title="Supplier price memory" description="Landed prices for the same product, specification, unit and lot size.">
        <div className="stack">
          {priceMemory(quoteHistory).map(({key, latest, first, count, change}) =>
            <details key={key} className="disclosure">
              <summary>{latest.productName} · {latest.quantity} {latest.unit} · {formatINR(latest.landedUnitPaise)}/{latest.unit}</summary>
              <p>{latest.specs || "No specification recorded"}</p>
              <p className="meta">{count} quote(s) · {formatDate(first.createdAt)} – {formatDate(latest.createdAt)}</p>
              <p>{change === null ? "Insufficient history for a trend" : change === 0 ? "Unchanged since first quote" :
                `${formatINR(Math.abs(change))} ${change > 0 ? "higher" : "lower"} per ${latest.unit} since the first quote of ${formatINR(first.landedUnitPaise)}`}</p>
              <Link className="link" href={`/app/requirements/${latest.requirementId}`}>Review latest source</Link>
            </details>)}
        </div>
      </Card>}

      <Card
        title="Negotiation intelligence"
        description="Observed negotiation patterns across requirements in this workspace."
        actions={
          <Badge
            tone={
              negotiationProfile.evidenceConfidence === "high"
                ? "solid"
                : negotiationProfile.evidenceConfidence === "medium"
                  ? "muted"
                  : "outline"
            }
          >
            {negotiationProfile.evidenceConfidence === "insufficient"
              ? "Insufficient negotiation history"
              : `${negotiationProfile.evidenceConfidence} confidence`}
          </Badge>
        }
      >
        <div className="grid-4" style={{ marginBottom: "0.9rem" }}>
          <Fact label="Completed">{negotiationProfile.completedCount}</Fact>
          <Fact label="Agreed">{negotiationProfile.agreedCount}</Fact>
          <Fact label="Freight waived">{negotiationProfile.freightWaivedCount}</Fact>
          <Fact label="Credit extended">{negotiationProfile.creditExtendedCount}</Fact>
        </div>
        <ul style={{ margin: 0, paddingLeft: "1.1rem" }} className="stack-sm">
          {negotiationProfile.patterns.map((pattern) => (
            <li key={pattern} className="meta">
              {pattern}
            </li>
          ))}
        </ul>
      </Card>

      <section className="grid-2" style={{ alignItems: "start" }}>
        <Card title="Contact">
          <div className="grid-2">
            <Fact label="Contact person">{supplier.contactName || "Not recorded"}</Fact>
            <Fact label="Phone">
              {supplier.phone ? (
                <a className="link" href={`tel:${supplier.phone}`}>
                  {supplier.phone}
                </a>
              ) : (
                "Not recorded"
              )}
            </Fact>
            <Fact label="Email">
              {supplier.email ? (
                <a className="link" href={`mailto:${supplier.email}`}>
                  {supplier.email}
                </a>
              ) : (
                "Not recorded"
              )}
            </Fact>
            <Fact label="Location">
              {[supplier.city, supplier.state].filter(Boolean).join(", ") || "Not recorded"}
            </Fact>
          </div>
          {supplier.notes ? (
            <div style={{ marginTop: "1rem" }}>
              <p className="label">Notes</p>
              <p style={{ whiteSpace: "pre-wrap" }}>{supplier.notes}</p>
            </div>
          ) : null}
        </Card>

        <Card title="Delivery and quality">
          <p className="meta">
            {verified.measuredDeliveries > 0 || verified.inspectedUnits > 0
              ? "Verified delivery reliability and quality outcomes recorded from purchase orders, receipts, and inspections."
              : "Verified delivery reliability and quality require purchase orders with receipts and inspections. No records exist yet, so ProcurePilot shows no score rather than guessing."}
          </p>
          <div className="grid-2" style={{ marginTop: "1rem" }}>
            <Fact label="On-time delivery">
              {verified.onTimeDeliveryRate !== null
                ? `${verified.onTimeDeliveryRate}% (${verified.onTimeDeliveries} of ${verified.measuredDeliveries} measured${
                    verified.averageDelayDays && verified.averageDelayDays > 0
                      ? `, avg +${verified.averageDelayDays}d`
                      : ""
                  })`
                : "Not yet measured"}
            </Fact>
            <Fact label="Defect rate">
              {verified.defectRateBp !== null
                ? `${(verified.defectRateBp / 100).toFixed(2)}% (${verified.defectiveUnits} defective of ${verified.inspectedUnits} inspected)`
                : "Not yet measured"}
            </Fact>
          </div>
        </Card>
      </section>

      <section className="stack">
        <div className="spread">
          <h2 style={{ fontSize: "1.35rem" }}>Purchase orders</h2>
          <span className="meta">{purchaseOrders.length} recorded</span>
        </div>
        {purchaseOrders.length === 0 ? (
          <EmptyState
            title="No purchase orders yet"
            description="Generate a purchase order from an approved agreement to begin tracking verified outcomes."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>PO</th>
                  <th>Requirement</th>
                  <th>Total</th>
                  <th>Promised</th>
                  <th>Status</th>
                  <th>Reconciliation</th>
                </tr>
              </thead>
              <tbody>
                {purchaseOrders.map((po) => (
                  <tr key={po.id}>
                    <td>
                      <Link className="link" href={`/app/orders/${po.id}`}>
                        {po.poNumber}
                      </Link>
                    </td>
                    <td>{po.requirementTitle}</td>
                    <td className="num">{formatINR(po.totalPaise)}</td>
                    <td className="num">{formatDate(po.promisedDeliveryDate)}</td>
                    <td>
                      <PoStatusBadge status={po.status} />
                    </td>
                    <td>
                      {po.reconciliationStatus ? (
                        <ReconciliationStatusBadge status={po.reconciliationStatus} />
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="stack">
        <div className="spread">
          <h2 style={{ fontSize: "1.35rem" }}>Negotiation history</h2>
          <span className="meta">{negotiationHistory.length} recorded</span>
        </div>
        {negotiationHistory.length === 0 ? (
          <EmptyState
            title="No negotiations yet"
            description="Start a negotiation from any quote on a requirement to track concessions and outcomes."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Requirement</th>
                  <th>Initial / unit</th>
                  <th>Current / unit</th>
                  <th>Rounds</th>
                  <th>Status</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {negotiationHistory.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <Link className="link" href={`/app/negotiations/${item.id}`}>
                        {item.requirementTitle}
                      </Link>
                      <div className="meta">{item.productName}</div>
                    </td>
                    <td className="num">{formatINR(item.initialLandedUnitPaise)}</td>
                    <td className="num">
                      <strong>{formatINR(item.currentLandedUnitPaise)}</strong>
                    </td>
                    <td className="num">{item.roundCount}</td>
                    <td>
                      <NegotiationStatusBadge status={item.status} />
                    </td>
                    <td className="num">{formatDate(item.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="stack">
        <div className="spread">
          <h2 style={{ fontSize: "1.35rem" }}>Quote history</h2>
          <span className="meta">{quoteHistory.length} recorded</span>
        </div>
        {quoteHistory.length === 0 ? (
          <EmptyState
            title="No quotes yet"
            description="Quotes recorded against a requirement will appear here with their landed cost."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Requirement</th>
                  <th>Product</th>
                  <th>Landed / unit</th>
                  <th>Landed total</th>
                  <th>Recorded</th>
                </tr>
              </thead>
              <tbody>
                {quoteHistory.map((quote) => (
                  <tr key={quote.id}>
                    <td>
                      <Link className="link" href={`/app/requirements/${quote.requirementId}`}>
                        {quote.requirementTitle}
                      </Link>
                    </td>
                    <td>{quote.productName}</td>
                    <td className="num">{formatINR(quote.landedUnitPaise)}</td>
                    <td className="num">{formatINR(quote.landedTotalPaise)}</td>
                    <td className="num">{formatDate(quote.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="stack">
        <div className="spread">
          <h2 style={{ fontSize: "1.35rem" }}>Outreach history</h2>
          <span className="meta">{outreachHistory.length} thread{outreachHistory.length === 1 ? "" : "s"}</span>
        </div>
        {outreachHistory.length === 0 ? (
          <EmptyState
            title="No outreach recorded"
            description="Draft a message from a requirement to start the record."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Requirement</th>
                  <th>Channel</th>
                  <th>Status</th>
                  <th>Sent</th>
                  <th>Responded</th>
                </tr>
              </thead>
              <tbody>
                {outreachHistory.map((thread) => (
                  <tr key={thread.id}>
                    <td>
                      <Link className="link" href={`/app/requirements/${thread.requirementId}`}>
                        {thread.requirementTitle}
                      </Link>
                    </td>
                    <td>{OUTREACH_CHANNEL_LABELS[thread.channel]}</td>
                    <td>
                      <Badge
                        tone={
                          thread.status === "responded"
                            ? "solid"
                            : thread.status === "sent"
                              ? "muted"
                              : "outline"
                        }
                      >
                        {OUTREACH_STATUS_LABELS[thread.status]}
                      </Badge>
                    </td>
                    <td className="num">{formatDateTime(thread.sentAt)}</td>
                    <td className="num">{formatDateTime(thread.respondedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

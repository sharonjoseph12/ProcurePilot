import { BuyerOutcomes } from "@/components/buyer-outcomes";
import { Spend } from "@/components/spend";
import { RatioRing } from "@/components/value-chart";
import type { Metadata } from "next";
import Link from "next/link";
import {
  EmptyState,
  NegotiationStatusBadge,
  PageHeader,
  PoStatusBadge,
  ReconciliationStatusBadge,
  Stat,
  StatusBadge,
} from "@/components/ui";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import { getBuyerOutcomes, getDashboard } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Overview" };

function todayLabel(): string {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date());
}

function actionLabel(action: string): string {
  if (action === "auth.login") return "signed in";
  if (action === "auth.register") return "created the workspace";
  if (action === "outreach.follow_up_recorded") return "recorded a supplier follow-up";
  return action.replace(/[._]/g, " ");
}

export default async function DashboardPage() {
  const user = await requireUser();
  const data = getDashboard(user.orgId);
  const measured = data.supplierPerformance.reduce((sum,s) => sum + s.measured, 0);
  const onTime = data.supplierPerformance.reduce((sum,s) => sum + s.onTime, 0);
  const canWrite = user.role !== "viewer";

  const gettingStarted = canWrite && data.suppliers === 0 && data.recent.length === 0
    && data.recentOrders.length === 0 && data.negotiationItems.length === 0;

  return (
    <div className="app-page">
      <PageHeader
        title="Overview"
        description={`${user.orgName} · ${todayLabel()}`}
        actions={canWrite && !gettingStarted ? (
          <>
            <Link className="btn btn-ghost" href="/app/suppliers/new">
              Add supplier
            </Link>
            <Link className="btn" href="/app/requirements/new">
              + New requirement
            </Link>
          </>
        ) : undefined}
      />

      <BuyerOutcomes data={getBuyerOutcomes(user.orgId)} />

      {gettingStarted ? (
        <section className="overview-start" aria-labelledby="start-title">
          <div className="stack-sm">
            <h2 id="start-title">What do you need to buy?</h2>
            <p>Describe the item, quantity and delivery date to start collecting quotes.</p>
          </div>
          <div className="row">
            <Link className="btn" href="/app/requirements/new">New requirement</Link>
            <Link className="link-button" href="/app/suppliers/new">Add supplier</Link>
          </div>
        </section>
      ) : (
        <section className="grid-4 overview-metrics" aria-label="Workspace summary">
          <Stat
            label="Active requirements"
            value={data.activeRequirements}
            hint="Sourcing, quoted, or negotiating"
          />
          <Stat
            label="Ongoing negotiations"
            value={data.ongoingNegotiations}
            hint={
              data.pendingApprovals > 0
                ? `${data.pendingApprovals} awaiting owner approval`
                : "Active commercial rounds"
            }
          />
          <Stat
            label="Pending supplier replies"
            value={data.awaitingReply}
            hint={`${data.quotesRecorded} quotes recorded`}
          />
          <Stat
            label="Purchase orders"
            value={data.activeOrders}
            hint={
              data.openDiscrepancies > 0 || data.delayedOrders > 0
                ? `${data.delayedOrders} delayed · ${data.openDiscrepancies} open ${data.openDiscrepancies === 1 ? "discrepancy" : "discrepancies"}`
                : `${data.expectedDeliveries} expected ${data.expectedDeliveries === 1 ? "delivery" : "deliveries"}`
            }
          />
        </section>
      )}

      {(data.supplierSpend.length > 0 || measured > 0) && <div className="overview-graphs">
        {data.supplierSpend.length > 0 && <Spend rows={data.supplierSpend} />}
        {measured > 0 && <section className="delivery-panel">
          <div className="row">
            <RatioRing value={onTime} total={measured} />
            <div><h2>On-time delivery</h2><p className="meta">{onTime} of {measured} receipts · {data.supplierPerformance.length} recent suppliers</p></div>
          </div>
          {data.supplierPerformance.map(s => <Link key={s.id} className="delivery-entry" href={`/app/suppliers/${s.id}`}>
            <span>{s.name}<small>{formatDate(s.firstDelivery)}{s.firstDelivery !== s.lastDelivery ? " – " + formatDate(s.lastDelivery) : ""}</small></span>
            <strong>{s.onTime} / {s.measured}</strong>
          </Link>)}
        </section>}
      </div>}

      {data.negotiationItems.length > 0 ? (
        <section className="stack">
          <div className="spread">
            <h2 style={{ fontSize: "1.35rem" }}>Ongoing negotiations</h2>
            <Link className="link-button" href="/app/negotiations">
              All negotiations
            </Link>
          </div>
          <div className="table-wrap">
            <table className="table record-table">
              <thead>
                <tr>
                  <th>Requirement</th>
                  <th>Supplier</th>
                  <th>Current / unit</th>
                  <th>Rounds</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.negotiationItems.map((item) => (
                  <tr key={item.id}>
                    <td data-label="Requirement">
                      <Link className="link" href={`/app/negotiations/${item.id}`}>
                        {item.requirementTitle}
                      </Link>
                    </td>
                    <td data-label="Supplier">{item.supplierName}</td>
                    <td data-label="Current / unit" className="num">
                      {formatINR(item.currentLandedUnitPaise)} / {item.unit}
                    </td>
                    <td data-label="Rounds" className="num">{item.roundCount}</td>
                    <td data-label="Status">
                      <NegotiationStatusBadge status={item.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {data.recentOrders.length > 0 ? (
        <section className="stack">
          <div className="spread">
            <div className="stack-sm">
              <h2 style={{ fontSize: "1.35rem" }}>Purchase orders &amp; reconciliation</h2>
              <div className="row meta">
                <Link className="link" href="/app/orders?view=expected">{data.expectedDeliveries} expected {data.expectedDeliveries === 1 ? "delivery" : "deliveries"}</Link>
                <Link className="link" href="/app/orders?view=delayed">{data.delayedOrders} delayed</Link>
                <Link className="link" href="/app/orders?view=discrepancies">{data.openDiscrepancies} open {data.openDiscrepancies === 1 ? "discrepancy" : "discrepancies"}</Link>
              </div>
            </div>
            <Link className="link-button" href="/app/orders">
              All orders
            </Link>
          </div>
          <div className="table-wrap">
            <table className="table record-table">
              <thead>
                <tr>
                  <th>PO</th>
                  <th>Supplier</th>
                  <th>Total</th>
                  <th>Promised</th>
                  <th>Status</th>
                  <th>Reconciliation</th>
                </tr>
              </thead>
              <tbody>
                {data.recentOrders.map((po) => (
                  <tr key={po.id}>
                    <td data-label="PO">
                      <Link className="link" href={`/app/orders/${po.id}`}>
                        {po.poNumber}
                      </Link>
                    </td>
                    <td data-label="Supplier">{po.supplierName}</td>
                    <td data-label="Total" className="num">{formatINR(po.totalPaise)}</td>
                    <td data-label="Promised" className="num">{formatDate(po.promisedDeliveryDate)}</td>
                    <td data-label="Status">
                      <PoStatusBadge status={po.status} />
                    </td>
                    <td data-label="Reconciliation">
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
        </section>
      ) : null}

      <section className={gettingStarted ? "stack" : "grid-2"}>
        {!gettingStarted ? (
          <div className="stack">
            <div className="spread">
              <h2 style={{ fontSize: "1.35rem" }}>Recent requirements</h2>
              <Link className="link-button" href="/app/requirements">
                All requirements
              </Link>
            </div>
            {data.recent.length === 0 ? (
              <EmptyState
                title="No active requirements"
                description="Open requirements will appear here."
              />
            ) : (
              <ul className="overview-requirements">
                {data.recent.map((requirement) => (
                  <li key={requirement.id}>
                    <div className="spread">
                      <Link className="link" href={`/app/requirements/${requirement.id}`}>
                        {requirement.title}
                      </Link>
                      <StatusBadge status={requirement.status} />
                    </div>
                    <p className="meta">
                      {requirement.quantity.toLocaleString("en-IN")} {requirement.unit}
                      {" · "}{requirement.quoteCount} {requirement.quoteCount === 1 ? "quote" : "quotes"}
                      {requirement.deliveryBy ? ` · Due ${formatDate(requirement.deliveryBy)}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}

        <div className="stack">
          <div className="spread">
            <h2 style={{ fontSize: "1.35rem" }}>Recent activity</h2>
            <Link className="link-button" href="/app/audit">
              Full log
            </Link>
          </div>
          {data.activity.length === 0 ? (
            <EmptyState
              title="No activity yet"
              description="Workspace activity will appear here."
            />
          ) : (
            <div className="card card-tight">
              <div className="timeline">
                {data.activity.map((entry) => (
                  <div className="timeline-item" key={entry.id}>
                    <span className="timeline-time">{formatDateTime(entry.createdAt)}</span>
                    <span>
                      <strong style={{ fontWeight: 600 }}>{entry.userName}</strong>{" "}
                      {actionLabel(entry.action)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

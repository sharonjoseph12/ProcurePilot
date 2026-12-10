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
import { getDashboard } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Overview" };

function todayLabel(): string {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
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
  const canWrite = user.role !== "viewer";

  return (
    <div className="app-page">
      <PageHeader
        title="Overview"
        description={`${user.orgName} · ${todayLabel()}`}
        actions={canWrite ? (
          <>
            <Link className="btn btn-ghost" href="/app/suppliers/new">
              Add supplier
            </Link>
            <Link className="btn" href="/app/requirements/new">
              New requirement
            </Link>
          </>
        ) : undefined}
      />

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
              ? `${data.delayedOrders} delayed · ${data.openDiscrepancies} open discrepancies`
              : `${data.expectedDeliveries} expected deliveries`
          }
        />
      </section>

      {canWrite && data.suppliers === 0 && data.recent.length === 0 ? (
        <section className="overview-start" aria-labelledby="start-title">
          <div className="stack-sm">
            <h2 id="start-title">Start with a purchase requirement</h2>
            <p className="meta">Describe what you need, then add suppliers as you request quotes.</p>
          </div>
          <Link className="link-button" href="/app/requirements/new">Describe a requirement</Link>
        </section>
      ) : null}

      {data.negotiationItems.length > 0 ? (
        <section className="stack">
          <div className="spread">
            <h2 style={{ fontSize: "1.35rem" }}>Ongoing negotiations</h2>
            <Link className="link-button" href="/app/negotiations">
              All negotiations
            </Link>
          </div>
          <div className="table-wrap">
            <table className="table">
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
                    <td>
                      <Link className="link" href={`/app/negotiations/${item.id}`}>
                        {item.requirementTitle}
                      </Link>
                    </td>
                    <td>{item.supplierName}</td>
                    <td className="num">
                      {formatINR(item.currentLandedUnitPaise)} / {item.unit}
                    </td>
                    <td className="num">{item.roundCount}</td>
                    <td>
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
              <p className="meta">{data.expectedDeliveries} expected deliveries · {data.delayedOrders} delayed</p>
            </div>
            <Link className="link-button" href="/app/orders">
              All orders
            </Link>
          </div>
          <div className="table-wrap">
            <table className="table">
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
                    <td>
                      <Link className="link" href={`/app/orders/${po.id}`}>
                        {po.poNumber}
                      </Link>
                    </td>
                    <td>{po.supplierName}</td>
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
        </section>
      ) : null}

      {data.supplierPerformance.length > 0 ? (
        <section className="stack">
          <div className="spread">
            <h2 style={{ fontSize: "1.35rem" }}>Supplier delivery performance</h2>
            <Link className="link-button" href="/app/suppliers">Supplier directory</Link>
          </div>
          <ul className="overview-performance">
            {data.supplierPerformance.map((supplier) => (
              <li key={supplier.id}>
                <Link className="link" href={`/app/suppliers/${supplier.id}`}>{supplier.name}</Link>
                <strong className="num">{supplier.onTime} of {supplier.measured} on time</strong>
                <span className="meta">
                  {formatDate(supplier.firstDelivery)}
                  {supplier.firstDelivery !== supplier.lastDelivery ? ` to ${formatDate(supplier.lastDelivery)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="grid-2" style={{ alignItems: "start" }}>
        <div className="stack">
          <div className="spread">
            <h2 style={{ fontSize: "1.35rem" }}>Needs attention</h2>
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

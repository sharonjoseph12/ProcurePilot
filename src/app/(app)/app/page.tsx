import type { Metadata } from "next";
import Link from "next/link";
import {
  EmptyState,
  NegotiationStatusBadge,
  PageHeader,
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
  const [entity, verb] = action.split(".");
  return `${(verb ?? action).replaceAll("_", " ")} ${entity ?? ""}`.trim();
}

export default async function DashboardPage() {
  const user = await requireUser();
  const data = getDashboard(user.orgId);

  return (
    <div className="app-page">
      <PageHeader
        eyebrow={todayLabel()}
        title="Overview"
        description={`What needs attention at ${user.orgName}. Every figure comes from records in this workspace.`}
        actions={
          <>
            <Link className="btn btn-ghost" href="/app/suppliers/new">
              Add supplier
            </Link>
            <Link className="btn" href="/app/requirements/new">
              New requirement
            </Link>
          </>
        }
      />

      <section className="grid-4" aria-label="Workspace summary">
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
          label="Quotes recorded"
          value={data.quotesRecorded}
          hint={`${data.suppliers} supplier${data.suppliers === 1 ? "" : "s"} in directory`}
        />
        <Stat
          label="Awaiting reply"
          value={data.awaitingReply}
          hint="Outreach sent, no response"
        />
      </section>

      {data.suppliers === 0 || data.recent.length === 0 ? (
        <section
          className={data.suppliers === 0 && data.recent.length === 0 ? "grid-2" : undefined}
          aria-label="Start here"
        >
          {data.suppliers === 0 ? (
            <div className="card">
              <p className="eyebrow">Step one</p>
              <h2 style={{ fontSize: "1.5rem", marginBlock: "0.35rem 0.5rem" }}>
                Add a supplier
              </h2>
              <p className="meta">
                Record who you buy from, what they supply, and how to reach them. Supplier
                history starts with the first quote.
              </p>
              <div style={{ marginTop: "1rem" }}>
                <Link className="btn btn-sm" href="/app/suppliers/new">
                  Add supplier
                </Link>
              </div>
            </div>
          ) : null}
          {data.recent.length === 0 ? (
            <div className="card">
              <p className="eyebrow">Step two</p>
              <h2 style={{ fontSize: "1.5rem", marginBlock: "0.35rem 0.5rem" }}>
                Describe a requirement
              </h2>
              <p className="meta">
                Write it the way you would message a colleague. ProcurePilot extracts the
                quantity, target, specifications, and deadline for you to confirm.
              </p>
              <div style={{ marginTop: "1rem" }}>
                <Link className="btn btn-sm" href="/app/requirements/new">
                  New requirement
                </Link>
              </div>
            </div>
          ) : null}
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
              description="Create a requirement to start comparing supplier quotes."
              action={
                <Link className="btn btn-sm" href="/app/requirements/new">
                  New requirement
                </Link>
              }
            />
          ) : (
            <div className="table-wrap">
              <table className="table table-compact">
                <thead>
                  <tr>
                    <th>Requirement</th>
                    <th>Delivery</th>
                    <th>Quotes</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recent.map((requirement) => (
                    <tr key={requirement.id}>
                      <td>
                        <Link className="link" href={`/app/requirements/${requirement.id}`}>
                          {requirement.title}
                        </Link>
                        <div className="meta">
                          {requirement.quantity.toLocaleString("en-IN")} {requirement.unit}
                        </div>
                      </td>
                      <td className="num">{formatDate(requirement.deliveryBy)}</td>
                      <td className="num">{requirement.quoteCount}</td>
                      <td>
                        <StatusBadge status={requirement.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
              description="Creating a supplier or requirement writes the first audit entry."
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
                      <span className="meta"> · {entry.entityType}</span>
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

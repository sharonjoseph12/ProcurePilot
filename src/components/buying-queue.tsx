import Link from "next/link";
import type { buyingQueue } from "@/lib/buying-queue";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import { EmptyState, NegotiationStatusBadge, ViewLinks } from "./ui";

type Rows = ReturnType<typeof buyingQueue>;

export function BuyingQueue({ rows, today, view }: { rows: Rows; today: string; view?: string }) {
  const open = rows.filter(row => !row.closed);
  const groups = [
    { key: "open", label: "Open", rows: open },
    { key: "replies", label: "Replies", rows: open.filter(row => row.item.pendingReply) },
    { key: "approval", label: "Approval", rows: open.filter(row => row.item.status === "pending_approval") },
    { key: "history", label: "History", rows: rows.filter(row => row.closed) },
  ];
  const selected = groups.find(group => group.key === view) ?? groups[0]!;
  return <>
    <ViewLinks label="Negotiations" path="/app/negotiations" selected={selected.key}
      views={groups.map(group => ({ key: group.key, label: group.label, count: group.rows.length }))} />
    {selected.rows.length ? (
      <section className="card buying-queue">
        <div className="stack-sm">
          <h2>{selected.key === "history" ? "Negotiation history" : "Next decisions"}</h2>
          <p className="meta">Supplier totals include GST and charges. {selected.key !== "history" && "Quote and order deadlines in the next two days come first. Order dates assume calendar days."}</p>
        </div>
        <ol>
          {selected.rows.map(({ item, total, unit, action, reason, href, urgent, orderBy, deadline, closed }) => {
            const detail = `/app/negotiations/${item.id}`;
            const change = total - item.initialLandedTotalPaise;
            return <li key={item.id}>
              <div className="stack-sm">
                <Link className="link" href={detail}><strong>{item.requirementTitle}</strong></Link>
                <span><Link className="link" href={`/app/suppliers/${item.supplierId}`}>{item.supplierName}</Link> · {item.quantity.toLocaleString("en-IN")} {item.unit}</span>
                <div className="row">
                  <NegotiationStatusBadge status={item.status} />
                  {!closed && item.validity && <span className={urgent && deadline === item.validity ? "badge" : "meta"}>
                    {item.validity === today ? "Expires today" :
                      `${item.validity < today ? "Expired" : "Expires"} ${formatDate(item.validity)}`}
                  </span>}
                  {!closed && orderBy && <span className={urgent && deadline === orderBy ? "badge" : "meta"}>
                    {orderBy === today ? "Order today to meet delivery" : `Order by ${formatDate(orderBy)} for delivery`}
                  </span>}
                </div>
              </div>
              <div className="stack-sm">
                <span className="eyebrow">{item.supplierRound ? `Supplier round ${item.supplierRound}` : "Original quote"}</span>
                <strong className="order-total">{formatINR(total)}</strong>
                <span className="meta">{formatINR(unit)}/{item.unit}
                  {change !== 0 && ` · ${formatINR(Math.abs(change))} ${change > 0 ? "above" : "below"} original`}</span>
              </div>
              <div className="stack-sm">
                <span>{reason}</span>
                <span className="meta">{item.roundCount} {item.roundCount === 1 ? "round" : "rounds"} · {formatDateTime(item.updatedAt)}</span>
              </div>
              <Link className="btn btn-ghost btn-sm" href={href}
                aria-label={`${action} · ${item.supplierName} · ${item.requirementTitle}`}>{action} →</Link>
            </li>;
          })}
        </ol>
      </section>
    ) : <EmptyState title={selected.key === "approval" ? "No approvals pending" :
      selected.key === "replies" ? "No pending replies matched to open negotiations" :
      selected.key === "history" ? "No past negotiations" : "No open negotiations"}
      description={selected.key === "replies" ? "Check the inbox for messages without a supplier or requirement match." : "Choose another view to see other negotiations."}
      action={selected.key === "replies" ? <Link className="btn" href="/app/inbox?view=messages">Open inbox</Link> : undefined} />}
  </>;
}

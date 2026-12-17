import type { Metadata } from "next";
import Link from "next/link";
import { Spend } from "@/components/spend";
import { RatioRing } from "@/components/value-chart";
import { PageHeader, Stat } from "@/components/ui";
import { purchases } from "@/lib/buying-store";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import { eventLabel, overview, purchaseEvents, type Stage } from "@/lib/overview";
import { getSuppliers } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Overview" };

function todayLabel() {
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" })
    .format(new Date());
}

const stages: { key: Stage; label: string }[] = [
  { key: "waiting", label: "Waiting on supplier" },
  { key: "decision", label: "Your decision" },
  { key: "payment", label: "Payment" },
  { key: "placed", label: "Placed" },
  { key: "closed", label: "Declined" },
];

const stageNote: Record<Stage, string> = {
  waiting: "Waiting on supplier", decision: "Needs your decision", payment: "Payment in progress",
  placed: "Order placed", closed: "Declined",
};

function Journey({ p, offers, status }: {
  p: { material: string; supplier: string; mrp: number; limit: number; quantity: number };
  offers: number[]; status: Stage;
}) {
  // The scale covers every marker: offers, your maximum and the MRP (either
  // of which may be the highest), so nothing is drawn outside the track.
  const lo = Math.min(...offers, p.limit, p.mrp);
  const hi = Math.max(...offers, p.limit, p.mrp);
  const span = Math.max(1, hi - lo);
  const x = (v: number) => Math.min(91, Math.max(9, 9 + 82 * (v - lo) / span));
  const first = offers[0]!;
  const last = offers.at(-1)!;
  const drop = first > last ? Math.round(1000 * (first - last) / first) / 10 : 0;
  return <li className="journey">
    <div className="spread journey-head">
      <span><strong>{p.material}</strong><small>{p.supplier} · {p.quantity.toLocaleString("en-IN")} pcs · {stageNote[status]}</small></span>
      <span className="journey-figure">
        {offers.length > 1 ? <>{formatINR(first)} → <strong>{formatINR(last)}</strong></> : <strong>{formatINR(last)}</strong>}
        <small>{drop ? `${drop}% lower · ${offers.length - 1} ${offers.length === 2 ? "counter" : "counters"}` : "per piece"}</small>
      </span>
    </div>
    <div className="journey-track" role="img"
      aria-label={`Offers ${offers.map(formatINR).join(", ")}; your maximum ${formatINR(p.limit)}; MRP ${formatINR(p.mrp)}`}>
      <span className="journey-zone" style={{ left: "0%", width: x(p.limit) + "%" }} />
      {offers.length > 1 && <span className="journey-path" style={{ left: x(last) + "%", width: (x(first) - x(last)) + "%" }} />}
      <span className="journey-mark" style={{ left: x(p.limit) + "%" }}><em>Max {formatINR(p.limit)}</em></span>
      <span className="journey-mark journey-mrp" style={{ left: x(p.mrp) + "%" }}><em>MRP {formatINR(p.mrp)}</em></span>
      {offers.map((o, i) => <i key={i} className={i === offers.length - 1 ? "journey-dot is-last" : "journey-dot"}
        style={{ left: x(o) + "%" }} title={`Offer ${i + 1}: ${formatINR(o)}`} />)}
    </div>
  </li>;
}

export default async function OverviewPage() {
  const user = await requireUser();
  const canWrite = user.role !== "viewer";
  const rows = purchases(user.orgId);
  const data = overview(rows, purchaseEvents(user.orgId));
  const hasSuppliers = getSuppliers(user.orgId).some(s => s.email);
  const needs = rows.filter(r => r.data.phase === "decision" || r.data.phase === "pay");
  const total = rows.length;
  const saved = data.mrpValue - data.paid;

  return <div className="app-page">
    <PageHeader title="Overview" description={`${user.orgName} · ${todayLabel()}`}
      actions={canWrite ? <>
        <Link className="btn btn-ghost" href="/app/suppliers">Add supplier</Link>
        {hasSuppliers && <Link className="btn" href="/app/requirements">+ New requirement</Link>}
      </> : undefined} />

    {total === 0 ? <section className="overview-start" aria-labelledby="start-title">
      <div className="stack-sm">
        <h2 id="start-title">What do you need to buy?</h2>
        <p>Add a supplier, then send a requirement. The agent emails them, negotiates twice at most and brings the final price here.</p>
      </div>
      {canWrite && <div className="row">
        <Link className="btn" href={hasSuppliers ? "/app/requirements" : "/app/suppliers"}>{hasSuppliers ? "New requirement" : "Add supplier"}</Link>
      </div>}
    </section> : <>
      <section className="grid-4 overview-metrics" aria-label="Workspace summary">
        <Stat label="Waiting on supplier" value={data.counts.waiting} hint="Price requests and counters in Gmail" />
        <Stat label="Needs your decision" value={data.counts.decision} hint="Final price ready to confirm" />
        <Stat label="Payment" value={data.counts.payment} hint="Confirmed, awaiting payment" />
        <Stat label="Orders placed" value={data.counts.placed} hint={data.paid ? formatINR(data.paid) + " paid" : "None yet"} />
      </section>

      <figure className="pipeline" aria-label="Requests by stage">
        <div className="pipeline-bar">
          {stages.filter(s => data.counts[s.key]).map(s => <span key={s.key} className={"pipeline-" + s.key}
            style={{ flexGrow: data.counts[s.key] }} title={`${s.label}: ${data.counts[s.key]}`} />)}
        </div>
        <figcaption className="pipeline-legend">
          {stages.filter(s => data.counts[s.key]).map(s => <span key={s.key}>
            <i className={"pipeline-" + s.key} aria-hidden />{s.label} <strong>{data.counts[s.key]}</strong></span>)}
          <span className="meta">{total} {total === 1 ? "request" : "requests"} in total</span>
        </figcaption>
      </figure>
    </>}

    {needs.length > 0 && <section className="card needs-panel">
      <h2>Needs you</h2>
      {needs.map(({ id, data: p }) => <div key={id} className="needs-row">
        <span><strong>{p.supplier}</strong><small>{p.material} · {p.quantity.toLocaleString("en-IN")} pcs</small></span>
        <span><strong>{formatINR(p.price! * p.quantity)}</strong>
          <small>{formatINR(p.price!)} per piece · {p.phase === "pay" ? "Pay & mark done" : "Confirm or deny"}</small></span>
        <Link className="btn btn-ghost btn-sm" href="/app/inbox">{p.phase === "pay" ? "Pay now" : "Review"}</Link>
      </div>)}
    </section>}

    {(data.spend.length > 0 || data.mrpValue > 0) && <div className="overview-graphs">
      {data.spend.length > 0 && <Spend rows={data.spend} />}
      {data.mrpValue > 0 && <section className="delivery-panel">
        <div className="row">
          <RatioRing value={Math.max(0, saved)} total={data.mrpValue} />
          <div><h2>Saved against MRP</h2>
            <p className="meta">{formatINR(Math.max(0, saved))} of {formatINR(data.mrpValue)} · {data.placed.length} {data.placed.length === 1 ? "order" : "orders"}</p></div>
        </div>
        {data.placed.slice(0, 4).map(o => <Link key={o.id} className="delivery-entry" href="/app/orders">
          <span>{o.material}<small>{o.supplier} · {formatDate(o.when)}</small></span>
          <strong>{formatINR(o.mrp - o.paid)} saved</strong>
        </Link>)}
      </section>}
    </div>}

    {data.journeys.length > 0 && <section className="card journeys">
      <div className="spread">
        <div className="stack-sm">
          <h2>Price journey</h2>
          <p className="meta">Each dot is a price the supplier quoted. The shaded zone is at or under your maximum.</p>
        </div>
        <Link className="link-button" href="/app/inbox">Open inbox</Link>
      </div>
      <ul>{data.journeys.map(j => <Journey key={j.id} p={j.p} offers={j.offers} status={j.stage} />)}</ul>
    </section>}

    {data.activity.length > 0 && <section className="stack">
      <div className="spread">
        <h2 style={{ fontSize: "1.35rem" }}>Recent activity</h2>
        <Link className="link-button" href="/app/audit">Full log</Link>
      </div>
      <div className="card card-tight"><div className="timeline">
        {data.activity.map((e, i) => <div className="timeline-item" key={i}>
          <span className="timeline-time">{formatDateTime(e.createdAt)}</span>
          <span><strong style={{ fontWeight: 600 }}>{eventLabel[e.action] ?? e.action.replace("purchase.", "").replaceAll("_", " ")}</strong>
            {e.action === "purchase.reply" && e.price ? ` · ${formatINR(e.price)}` : ""}
            <span className="meta"> · {data.names.get(e.entityId) ?? "Request"}</span></span>
        </div>)}
      </div></div>
    </section>}
  </div>;
}

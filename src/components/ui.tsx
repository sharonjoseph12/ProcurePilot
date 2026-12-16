import Link from "next/link";
import { FluidNav } from "./fluid-nav";
import type { ReactNode } from "react";
import type {
  NegotiationStatus,
  PoStatus,
  ReconciliationStatus,
  RequirementStatus,
  Verification,
} from "@/lib/db/schema";
import type { BenchmarkPosition } from "@/lib/benchmark";
import { formatINR } from "@/lib/format";
import {
  NEGOTIATION_STATUS_LABELS,
  PO_STATUS_LABELS,
  RECONCILIATION_STATUS_LABELS,
  REQUIREMENT_STATUS_LABELS,
} from "@/lib/status";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link className="logo" href={href} aria-label="ProcurePilot home">
      <span className="logo-mark" aria-hidden />
      ProcurePilot
    </Link>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div className="stack-sm" style={{ maxWidth: "58ch" }}>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1 className="page-title">{title}</h1>
        {description ? <p className="lede">{description}</p> : null}
      </div>
      {actions ? <div className="row">{actions}</div> : null}
    </header>
  );
}

export function ViewLinks({
  label, path, views, selected,
}: {
  label: string;
  path: string;
  views: { key: string; label: string; count?: number }[];
  selected: string;
}) {
  return (
    <FluidNav className="view-links" label={label}>
      {views.map((view, index) => (
        <Link
          key={view.key}
          href={index === 0 ? path : `${path}?view=${view.key}`}
          aria-current={selected === view.key ? "page" : undefined}
        >
          {view.label}
          {view.count !== undefined ? <span>{view.count}</span> : null}
        </Link>
      ))}
    </FluidNav>
  );
}

export function Card({
  title,
  description,
  actions,
  children,
  className = "",
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`card ${className}`.trim()}>
      {title || description || actions ? (
        <div className="spread" style={{ marginBottom: "0.9rem" }}>
          <div className="stack-sm">
            {title ? <h2 style={{ fontSize: "1.25rem" }}>{title}</h2> : null}
            {description ? <p className="meta">{description}</p> : null}
          </div>
          {actions ? <div className="row">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
}) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {hint ? <span className="stat-hint">{hint}</span> : null}
    </div>
  );
}

export function Badge({
  children,
  tone = "muted",
}: {
  children: ReactNode;
  tone?: "solid" | "muted" | "outline";
}) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function StatusBadge({ status }: { status: RequirementStatus }) {
  const tone =
    status === "approved"
      ? "solid"
      : status === "cancelled" || status === "closed"
        ? "outline"
        : "muted";
  return <Badge tone={tone}>{REQUIREMENT_STATUS_LABELS[status]}</Badge>;
}

export function NegotiationStatusBadge({ status }: { status: NegotiationStatus }) {
  const tone =
    status === "agreed"
      ? "solid"
      : status === "walked_away" || status === "rejected"
        ? "outline"
        : "muted";
  return <Badge tone={tone}>{NEGOTIATION_STATUS_LABELS[status]}</Badge>;
}

export function PoStatusBadge({ status }: { status: PoStatus }) {
  const tone =
    status === "completed"
      ? "solid"
      : status === "cancelled" || status === "draft"
        ? "outline"
        : "muted";
  return <Badge tone={tone}>{PO_STATUS_LABELS[status]}</Badge>;
}

export function ReconciliationStatusBadge({
  status,
}: {
  status: ReconciliationStatus;
}) {
  const tone =
    status === "matched"
      ? "solid"
      : status === "discrepancy_open"
        ? "outline"
        : "muted";
  return <Badge tone={tone}>{RECONCILIATION_STATUS_LABELS[status]}</Badge>;
}

export function VerificationBadge({ verification }: { verification: Verification }) {
  return (
    <Badge tone={verification === "verified" ? "solid" : "outline"}>
      {verification === "verified" ? "Verified" : "Unverified"}
    </Badge>
  );
}

export function PositionBadge({ position }: { position: BenchmarkPosition }) {
  const label =
    position === "below" ? "Below range" : position === "above" ? "Above range" : "Within range";
  return (
    <Badge tone={position === "below" ? "solid" : position === "above" ? "outline" : "muted"}>
      {label}
    </Badge>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      <p style={{ maxWidth: "46ch", marginInline: "auto" }}>{description}</p>
      {action ? <div style={{ marginTop: "0.9rem" }}>{action}</div> : null}
    </div>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  required,
  children,
  full,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
  full?: boolean;
}) {
  return (
    <div className={full ? "field-full" : undefined}>
      <label className="label" htmlFor={htmlFor}>
        {label}
        {required ? <span aria-hidden> *</span> : null}
      </label>
      {children}
      {hint ? <p className="hint">{hint}</p> : null}
    </div>
  );
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="stack-sm" style={{ gap: "0.15rem" }}>
      <span className="eyebrow">{label}</span>
      <span>{children}</span>
    </div>
  );
}

export function WarningList({ items }: { items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="form-error" role="status">
      <strong>Check these before saving</strong>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

export function SourceNote({ children }: { children: ReactNode }) {
  return (
    <p className="hint" style={{ marginTop: "0.9rem" }}>
      {children}
    </p>
  );
}

export function BenchmarkBar({
  benchmark,
  quotes,
}: {
  benchmark: { min: number; p25: number; p75: number; max: number; median: number };
  quotes: Array<{ unitPaise: number; label: string }>;
}) {
  const span = benchmark.max - benchmark.min;
  const position = (value: number) =>
    span === 0 ? 50 : Math.min(97, Math.max(3, ((value - benchmark.min) / span) * 100));

  return (
    <div className="benchmark-bar" aria-hidden>
      <span
        className="benchmark-range"
        style={{
          left: `${position(benchmark.p25)}%`,
          width: `${Math.max(2, position(benchmark.p75) - position(benchmark.p25))}%`,
        }}
      />
      <span
        className="benchmark-marker"
        style={{ left: `${position(benchmark.median)}%` }}
        data-label="median"
      />
      {quotes.map((quote) => (
        <span
          key={`${quote.label}-${quote.unitPaise}`}
          className="quote-marker"
          style={{ left: `${position(quote.unitPaise)}%` }}
          title={`${quote.label}: ${formatINR(quote.unitPaise)}`}
        />
      ))}
    </div>
  );
}

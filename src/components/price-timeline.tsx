"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { dailyPrices } from "@/lib/benchmark";
import { formatDate, formatINR } from "@/lib/format";

type Observation = {
  date: string;
  unitPaise: number;
  source: string;
  supplier: string;
  href: string | null;
};

export function PriceTimeline({ evidence }: { evidence: Observation[] }) {
  const days = useMemo(() => dailyPrices(evidence), [evidence]);
  const [chosen, setChosen] = useState<number | null>(null);
  const index = Math.min(chosen ?? days.length - 1, days.length - 1);
  const current = days[index];
  if (!current) return null;
  const first = days[0]!;
  const last = days[days.length - 1]!;
  const min = days.reduce((value, day) => Math.min(value, day.median), first.median);
  const max = days.reduce((value, day) => Math.max(value, day.median), first.median);
  const change = last.median - first.median;
  const start = Date.parse(first.date);
  const duration = Date.parse(last.date) - start;
  const x = (date: string) => duration ? 100 * (Date.parse(date) - start) / duration : 0;
  const y = (price: number) => max === min ? 50 : 90 - 80 * (price - min) / (max - min);
  return <div className="price-timeline">
    {days.length > 1 && <figure>
      <figcaption className="spread">
        <strong>Daily median</strong>
        <span className="meta">{change === 0 ? "Unchanged" : `${formatINR(Math.abs(change))} ${change > 0 ? "higher" : "lower"}`} over {days.length} observed days</span>
      </figcaption>
      <div className="timeline-scale">
        <div className="timeline-axis meta">
          <span>{formatINR(max)}</span>
          {max !== min && <span>{formatINR(min)}</span>}
        </div>
        <div className="timeline-plot">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            <polyline points={days.map(d => `${x(d.date)},${y(d.median)}`).join(" ")}
              stroke="currentColor" fill="none" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
          <span className="timeline-point" style={{ left: x(current.date) + "%", top: y(current.median) + "%" }} />
        </div>
      </div>
      <div className="spread meta"><span>{formatDate(first.date)}</span><span>{formatDate(last.date)}</span></div>
      <div className="timeline-controls">
        <button className="btn btn-sm btn-ghost" type="button" aria-label="Previous observed day"
          disabled={index === 0} onClick={() => setChosen(index - 1)}>←</button>
        <span className="meta" aria-live="polite">{formatDate(current.date)} · {current.count} {current.count === 1 ? "price" : "prices"} · <strong>{formatINR(current.median)}</strong></span>
        <button className="btn btn-sm btn-ghost" type="button" aria-label="Next observed day"
          disabled={index === days.length - 1} onClick={() => setChosen(index + 1)}>→</button>
      </div>
    </figure>}
    <details className="disclosure">
      <summary>View price sources ({evidence.length})</summary>
      <p className="meta">Issued orders replace their original quotes. Prices can vary by lot size and specification.</p>
      <div className="import-preview">
        <table className="table record-table">
          <thead><tr><th>Supplier</th><th>Observed</th><th>Source</th><th>Landed / unit</th></tr></thead>
          <tbody>{evidence.map((record,i) => <tr key={i}>
            <td data-label="Supplier">{record.supplier}</td>
            <td data-label="Observed">{formatDate(record.date)}</td>
            <td data-label="Source">{record.href ? <Link className="link" href={record.href}>{record.source}</Link> : record.source}</td>
            <td data-label="Landed / unit">{formatINR(record.unitPaise)}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </details>
  </div>;
}

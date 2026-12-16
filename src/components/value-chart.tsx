import Link from "next/link";
import { formatINR } from "@/lib/format";

export function ValueChart({ label, rows }: {
  label: string;
  rows: { label: string; paise: number; href?: string }[];
}) {
  const max = Math.max(1, ...rows.map(row => row.paise));
  return <figure className="value-chart" aria-label={label}>
    {rows.map((row, i) => {
      const content = <>
        <span>{row.label}</span>
        <span className="bar-track" aria-hidden><i style={{ width: (100 * row.paise / max) + "%" }} /></span>
        <strong>{formatINR(row.paise)}</strong>
      </>;
      return row.href
        ? <Link className="bar-row" key={i} href={row.href}>{content}</Link>
        : <div className="bar-row" key={i}>{content}</div>;
    })}
  </figure>;
}

export function RatioRing({ value, total }: {value: number; total: number}) {
  const percent = Math.round(100 * value / total);
  return <div className="ratio-ring">
    <svg viewBox="0 0 100 100" aria-hidden>
      <circle cx="50" cy="50" r="44" stroke="var(--wash-strong)" />
      <circle cx="50" cy="50" r="44" stroke="currentColor" pathLength="100" strokeDasharray={`${percent} 100`} />
    </svg>
    <span>{percent}%</span>
  </div>;
}

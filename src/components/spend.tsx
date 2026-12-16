"use client";

import { useState } from "react";
import { formatINR } from "@/lib/format";
import { ValueChart } from "./value-chart";

export function Spend({rows}: {rows: {name: string; id: string; total: number; orders: number}[]}) {
  const [expanded, setExpanded] = useState(false);
  const total = rows.reduce((sum,row) => sum + row.total, 0);
  const count = rows.reduce((sum,row) => sum + row.orders, 0);
  return <section className="spend-panel">
    <div className="spread">
      <h2>Orders by supplier</h2>
      <span className="spend-total">{formatINR(total)}</span>
    </div>
    <p>{count} issued {count === 1 ? "order" : "orders"} · All time · Excludes cancellations</p>
    <ValueChart label="Total order value by supplier" rows={rows.slice(0, expanded ? rows.length : 5).map(row => ({
      label: row.name, paise: row.total, href: `/app/suppliers/${row.id}`,
    }))} />
    {rows.length > 5 && <button className="chart-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {expanded ? "Show top five" : `View all ${rows.length} suppliers`}
    </button>}
  </section>;
}

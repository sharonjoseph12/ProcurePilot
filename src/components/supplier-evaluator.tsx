"use client";

import Link from "next/link";
import { useState } from "react";
import { Card, SourceNote } from "@/components/ui";
import type { Benchmark } from "@/lib/benchmark";
import { formatINR } from "@/lib/format";
import {
  evaluateSuppliersForRequirement,
  type EvaluationPriority,
  type SupplierCandidate,
} from "@/lib/negotiation";

const PRIORITIES: Array<{ id: EvaluationPriority; label: string }> = [
  { id: "balanced", label: "Balanced" },
  { id: "lowest_cost", label: "Lowest cost" },
  { id: "fastest_delivery", label: "Fastest" },
  { id: "verified_terms", label: "Trust & credit" },
];

export function SupplierEvaluator({
  candidates,
  benchmark,
  unit,
}: {
  candidates: SupplierCandidate[];
  benchmark: Benchmark | null;
  unit: string;
}) {
  const [priority, setPriority] = useState<EvaluationPriority>("balanced");
  const ranked = evaluateSuppliersForRequirement(candidates, benchmark, priority);
  const top = ranked[0];

  const held = candidates.filter((item) => item.blocker);
  const noDelivery = priority === "fastest_delivery" && top?.deliveryDays === null;
  const lowest = Math.min(...ranked.map(item => item.effectiveLandedTotalPaise));
  const highest = Math.max(1, ...ranked.map(item => item.effectiveLandedTotalPaise));

  return (
    <Card title="Compare supplier offers" className="offer-review">
      {top ? (
        <>
          <div className="offer-priorities" role="group" aria-label="Evaluation priority">
            {PRIORITIES.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={priority === option.id}
                onClick={() => setPriority(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="offer-lead" role="status">
            <p className="eyebrow">{noDelivery ? "Delivery unknown" : ranked.length === 1
              ? "Single offer" : "Ranked first · " + PRIORITIES.find(p => p.id === priority)?.label}</p>
            <h3>{noDelivery ? "Ask for delivery dates" : top.supplierName}</h3>
            <p className="meta">{noDelivery ? "Sorted by order total until a supplier confirms timing." : top.tradeOffSummary}</p>
          </div>
          <p className="eyebrow">Landed order totals</p>
          <ol>
            {ranked.map((item) => (
              <li key={item.quoteId}>
                <div className="spread">
                  <Link className="link" href={item.negotiationId
                    ? "/app/negotiations/" + item.negotiationId
                    : "/app/suppliers/" + item.supplierId}>
                    {item.supplierName}
                  </Link>
                  <strong className="mono">{formatINR(item.effectiveLandedTotalPaise)}</strong>
                </div>
                <span className="bar-track" aria-hidden><i style={{width: (100 * item.effectiveLandedTotalPaise / highest) + "%"}} /></span>
                <div className="spread meta">
                  <span>{formatINR(item.effectiveLandedUnitPaise)} / {unit} · {item.deliveryDays === null ? "Delivery unknown" : item.deliveryDays + " days"}</span>
                  <span>{item.effectiveLandedTotalPaise > lowest
                    ? "+" + formatINR(item.effectiveLandedTotalPaise - lowest) + " vs lowest"
                    : item.roundCount ? "Round " + item.roundCount : "Initial quote"}</span>
                </div>
                {item.rank > 1 || noDelivery ? (
                  <details>
                    <summary>Review terms</summary>
                    <p className="meta">{item.tradeOffSummary}</p>
                  </details>
                ) : null}
              </li>
            ))}
          </ol>
          <SourceNote>
            Balanced ranking weighs cost, delivery speed, verification and credit.
            Late deliveries and defects count only when measured.
          </SourceNote>
        </>
      ) : <p role="status">No offers are ready to compare.</p>}
      {held.length > 0 ? (
        <section className="offer-held">
          <h3>Outside the ranking ({held.length})</h3>
          {held.map(item => (
            <div key={item.quoteId}>
              <strong>{item.supplierName}</strong>
              <p className="meta">{item.blocker}</p>
              {item.negotiationId ? (
                <Link className="link-button" href={"/app/negotiations/" + item.negotiationId}>
                  Review negotiation
                </Link>
              ) : null}
            </div>
          ))}
        </section>
      ) : null}
    </Card>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Card, SourceNote } from "@/components/ui";
import type { Benchmark } from "@/lib/benchmark";
import { formatINR } from "@/lib/format";
import {
  evaluateSuppliersForRequirement,
  type EvaluationPriority,
  type SupplierCandidate,
} from "@/lib/negotiation";

const PRIORITIES: Array<{ id: EvaluationPriority; label: string }> = [
  { id: "balanced", label: "Balanced value" },
  { id: "lowest_cost", label: "Lowest landed cost" },
  { id: "fastest_delivery", label: "Fastest delivery" },
  { id: "verified_terms", label: "Verified & credit terms" },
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

  if (ranked.length === 0) return null;

  return (
    <Card
      title="Supplier evaluation & recommendation"
      description="Compares latest negotiated offers alongside initial quotes. Missing history is never penalized."
      actions={
        <div className="row" role="group" aria-label="Evaluation priority">
          {PRIORITIES.map((option) => (
            <button
              key={option.id}
              type="button"
              className={`btn btn-sm ${priority === option.id ? "" : "btn-ghost"}`}
              onClick={() => setPriority(option.id)}
            >
              {option.label}
            </button>
          ))}
        </div>
      }
    >
      {top ? (
        <div
          className="card card-tight stack-sm"
          style={{ background: "var(--wash)", marginBottom: "1rem" }}
        >
          <div className="spread">
            <div>
              <p className="eyebrow">Recommended under {PRIORITIES.find((p) => p.id === priority)?.label}</p>
              <strong style={{ fontSize: "1.05rem" }}>{top.supplierName}</strong>
            </div>
            <Badge tone="solid">
              {formatINR(top.effectiveLandedUnitPaise)} / {unit}
            </Badge>
          </div>
          <p className="meta">{top.tradeOffSummary}</p>
        </div>
      ) : null}

      <div className="stack-sm">
        {ranked.map((item) => (
          <div
            key={item.quoteId}
            className="spread"
            style={{
              padding: "0.7rem 0",
              borderBottom: "1px solid var(--line)",
              alignItems: "flex-start",
            }}
          >
            <div className="stack-sm" style={{ gap: "0.25rem", maxWidth: "66ch" }}>
              <div className="row">
                <span className="mono" style={{ fontWeight: 650 }}>
                  #{item.rank}
                </span>
                <Link className="link" href={`/app/suppliers/${item.supplierId}`}>
                  {item.supplierName}
                </Link>
                {item.negotiationId ? (
                  <Link className="link-button" href={`/app/negotiations/${item.negotiationId}`}>
                    Negotiation ({item.roundCount} round{item.roundCount === 1 ? "" : "s"})
                  </Link>
                ) : (
                  <span className="meta">Initial quote</span>
                )}
              </div>
              <p className="meta">{item.tradeOffSummary}</p>
            </div>
            <div style={{ textAlign: "right" }}>
              <div className="mono">
                <strong>{formatINR(item.effectiveLandedUnitPaise)}</strong> / {unit}
              </div>
              <div className="meta mono">{formatINR(item.effectiveLandedTotalPaise)} total</div>
              {item.savingsUnitPaise > 0 ? (
                <div className="meta mono">
                  Saved {formatINR(item.savingsUnitPaise)}/{unit}
                </div>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      <SourceNote>
        Delivery reliability and defect rates reflect verified purchase-order receipts and
        inspections where available; unmeasured suppliers are kept neutral and labelled not yet
        measured.
      </SourceNote>
    </Card>
  );
}

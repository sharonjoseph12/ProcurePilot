import type { ReconciliationSummary } from "./purchase";
import type { PoStatus } from "./db/schema";
import { roundHalfUp } from "./money";

export type OrderEvidence = Pick<ReconciliationSummary,
  "orderedQuantity" | "receivedQuantity" | "inspectedQuantity" | "acceptedQuantity" |
  "defectiveQuantity" | "invoicedQuantity" | "poTotalPaise" | "invoicedTotalPaise" | "status"
>;

export function savingsReceipt(quote: number, status: PoStatus, s: OrderEvidence) {
  const complete = status === "completed" && s.orderedQuantity > 0 &&
    [s.receivedQuantity, s.inspectedQuantity, s.acceptedQuantity, s.invoicedQuantity]
      .every(q => q === s.orderedQuantity) && s.defectiveQuantity === 0;
  const verified = complete && s.status !== "discrepancy_open" && s.invoicedTotalPaise > 0 &&
    (s.poTotalPaise === s.invoicedTotalPaise || s.status === "resolved");
  return {
    projected: quote - s.poTotalPaise,
    variance: s.invoicedQuantity === s.orderedQuantity ? s.invoicedTotalPaise - s.poTotalPaise : null,
    actual: verified ? quote - s.invoicedTotalPaise : null,
    perAccepted: verified ? roundHalfUp(s.invoicedTotalPaise, s.acceptedQuantity) : null,
  };
}

type Observation = {
  productKey: string; productName: string; specs: string; quantity: number; unit: string;
  createdAt: string; landedUnitPaise: number; requirementId: string;
};

export function priceMemory(rows: Observation[]) {
  const groups = new Map<string, Observation[]>();
  for (const row of rows) {
    const key = JSON.stringify([row.productKey, row.specs.trim(), row.unit, row.quantity]);
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  return Array.from(groups, ([key, group]) => {
    group.sort((a,b) => b.createdAt.localeCompare(a.createdAt));
    const latest = group[0]!;
    const first = group[group.length - 1]!;
    return { key, latest, first, count: group.length,
      change: group.length > 1 ? latest.landedUnitPaise - first.landedUnitPaise : null };
  });
}

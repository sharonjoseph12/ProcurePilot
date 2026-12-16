import type { PoStatus } from "./db/schema";
import { savingsReceipt, type OrderEvidence } from "./evidence";
import { formatINR } from "./format";
import { roundHalfUp } from "./money";

export function billingCheck(s: OrderEvidence) {
  if (s.status !== "discrepancy_open" || s.invoicedTotalPaise <= 0 || s.orderedQuantity <= 0) return null;
  // Never count the same invoice twice. A PO excess has a firm baseline.
  if (s.invoicedTotalPaise > s.poTotalPaise) {
    return { label: "Above order total", amount: s.invoicedTotalPaise - s.poTotalPaise, basis: s.poTotalPaise };
  }
  // Uninspected goods and units still awaiting a disposition are not rejections.
  if (!s.receivedQuantity || s.inspectedQuantity !== s.receivedQuantity ||
      s.acceptedQuantity + s.defectiveQuantity !== s.inspectedQuantity) return null;
  const basis = roundHalfUp(s.poTotalPaise * s.acceptedQuantity, s.orderedQuantity);
  if (basis >= s.invoicedTotalPaise) return null;
  return { label: "Above estimated accepted value", amount: s.invoicedTotalPaise - basis, basis };
}

export function clarification(poNumber: string, unit: string, numbers: string[], s: OrderEvidence) {
  const check = billingCheck(s);
  if (!check) return null;
  const invoices = numbers.length ? " (" + numbers.join(", ") + ")" : "";
  const detail = s.invoicedTotalPaise > s.poTotalPaise
    ? "The order total is " + formatINR(s.poTotalPaise) + "."
    : "We recorded " + s.acceptedQuantity + " accepted out of " + s.orderedQuantity + " " + unit +
      " ordered. The estimated value at the order rate is " + formatINR(check.basis) + ".";
  return "Hello, could you help reconcile " + poNumber + "? Our invoices" + invoices +
    " total " + formatINR(s.invoicedTotalPaise) + ". " + detail +
    " Could you explain the " + formatINR(check.amount) +
    " difference and share any supporting documents or credit note?";
}

type Order = OrderEvidence & {
  id: string; poNumber: string; supplier: string; product: string;
  poStatus: PoStatus; quote: number | null;
};

export function buyerOutcomes(rows: Order[]) {
  const checks = [];
  const verified = [];
  let completed = 0;
  let reductions = 0;
  let increases = 0;
  for (const row of rows) {
    if (["draft", "awaiting_approval", "cancelled"].includes(row.poStatus)) continue;
    const order = { id: row.id, poNumber: row.poNumber, supplier: row.supplier, product: row.product };
    const check = billingCheck(row);
    if (check) checks.push({ ...order, ...check, billed: row.invoicedTotalPaise });
    if (row.poStatus !== "completed") continue;
    completed++;
    if (row.quote === null) continue;
    const { actual } = savingsReceipt(row.quote, row.poStatus, row);
    if (actual === null) continue;
    verified.push({ ...order, actual, quote: row.quote, billed: row.invoicedTotalPaise });
    if (actual > 0) reductions += actual;
    else increases -= actual;
  }
  checks.sort((a, b) => b.amount - a.amount || a.poNumber.localeCompare(b.poNumber));
  return { checks, verified, completed, reductions, increases, net: reductions - increases };
}

import type { PoStatus, ReconciliationStatus } from "./db/schema";
import { formatINR } from "./format";
import { roundHalfUp, type Paise } from "./money";

export type DiscrepancyFlag = {
  code:
    | "missing_quantity"
    | "over_received"
    | "defective_goods"
    | "invoice_quantity_mismatch"
    | "invoice_amount_mismatch"
    | "invoice_exceeds_accepted"
    | "uninspected_receipts"
    | "delayed_delivery";
  severity: "warning" | "discrepancy";
  message: string;
};

export type ReconciliationSummary = {
  status: ReconciliationStatus;
  orderedQuantity: number;
  receivedQuantity: number;
  outstandingQuantity: number;
  inspectedQuantity: number;
  acceptedQuantity: number;
  defectiveQuantity: number;
  invoicedQuantity: number;
  poTotalPaise: Paise;
  invoicedTotalPaise: Paise;
  acceptedValuePaise: Paise;
  overbilledPaise: Paise;
  flags: DiscrepancyFlag[];
};

export type VerifiedSupplierMetrics = {
  measuredDeliveries: number;
  onTimeDeliveries: number;
  onTimeDeliveryRate: number | null;
  averageDelayDays: number | null;
  delayedReportsCount: number;
  inspectedUnits: number;
  acceptedUnits: number;
  defectiveUnits: number;
  defectRateBp: number | null;
  completedOrderCount: number;
};

export function formatPoNumber(year: number, sequence: number): string {
  return `PO-${year}-${String(sequence).padStart(4, "0")}`;
}

export function computeInvoiceTotal(
  invoicedQuantity: number,
  invoicedUnitPaise: Paise,
  invoicedTaxPaise: Paise,
  invoicedExtrasPaise: Paise,
): Paise {
  return invoicedQuantity * invoicedUnitPaise + invoicedTaxPaise + invoicedExtrasPaise;
}

function diffDays(promisedIso: string, actualIso: string): number {
  const promised = new Date(`${promisedIso.slice(0, 10)}T12:00:00Z`).getTime();
  const actual = new Date(`${actualIso.slice(0, 10)}T12:00:00Z`).getTime();
  if (Number.isNaN(promised) || Number.isNaN(actual)) return 0;
  return Math.round((actual - promised) / 86_400_000);
}

/**
 * Deterministic four-way reconciliation across Purchase Order, Goods Received,
 * Quality Inspection, and Supplier Invoices (PRD §6.11).
 */
export function reconcilePurchaseOrder(input: {
  poQuantity: number;
  poTotalPaise: Paise;
  poStatus: PoStatus;
  promisedDeliveryDate: string | null;
  deliveries: Array<{
    receivedQuantity: number;
    actualDeliveryDate: string;
    delayReported: boolean;
  }>;
  inspections: Array<{
    inspectedQuantity: number;
    acceptedQuantity: number;
    defectiveQuantity: number;
  }>;
  invoices: Array<{
    invoicedQuantity: number;
    invoicedTotalPaise: Paise;
  }>;
  alreadyResolved?: boolean;
}): ReconciliationSummary {
  const receivedQuantity = input.deliveries.reduce(
    (sum, d) => sum + d.receivedQuantity,
    0,
  );
  const outstandingQuantity = Math.max(0, input.poQuantity - receivedQuantity);
  const inspectedQuantity = input.inspections.reduce(
    (sum, i) => sum + i.inspectedQuantity,
    0,
  );
  const acceptedQuantity = input.inspections.reduce(
    (sum, i) => sum + i.acceptedQuantity,
    0,
  );
  const defectiveQuantity = input.inspections.reduce(
    (sum, i) => sum + i.defectiveQuantity,
    0,
  );
  const invoicedQuantity = input.invoices.reduce(
    (sum, inv) => sum + inv.invoicedQuantity,
    0,
  );
  const invoicedTotalPaise = input.invoices.reduce(
    (sum, inv) => sum + inv.invoicedTotalPaise,
    0,
  );
  const overbilledPaise = Math.max(0, invoicedTotalPaise - input.poTotalPaise);
  const acceptedValuePaise =
    input.poQuantity > 0
      ? roundHalfUp(input.poTotalPaise * acceptedQuantity, input.poQuantity)
      : 0;

  const flags: DiscrepancyFlag[] = [];
  const hasAnyRecord =
    input.deliveries.length > 0 ||
    input.inspections.length > 0 ||
    input.invoices.length > 0;

  if (receivedQuantity > input.poQuantity) {
    flags.push({
      code: "over_received",
      severity: "discrepancy",
      message: `${receivedQuantity - input.poQuantity} extra units received above PO quantity (${input.poQuantity}).`,
    });
  } else if (
    receivedQuantity < input.poQuantity &&
    (receivedQuantity > 0 || invoicedQuantity > 0 || input.poStatus === "completed")
  ) {
    flags.push({
      code: "missing_quantity",
      severity: "discrepancy",
      message: `${input.poQuantity - receivedQuantity} unit${
        input.poQuantity - receivedQuantity === 1 ? "" : "s"
      } short vs PO (${receivedQuantity} received of ${input.poQuantity} ordered).`,
    });
  }

  if (defectiveQuantity > 0) {
    flags.push({
      code: "defective_goods",
      severity: "discrepancy",
      message: `${defectiveQuantity} defective unit${
        defectiveQuantity === 1 ? "" : "s"
      } recorded in quality inspection.`,
    });
  }

  if (receivedQuantity > inspectedQuantity) {
    flags.push({
      code: "uninspected_receipts",
      severity: "warning",
      message: `${receivedQuantity - inspectedQuantity} received unit${
        receivedQuantity - inspectedQuantity === 1 ? "" : "s"
      } awaiting quality inspection.`,
    });
  }

  if (invoicedQuantity > 0 && invoicedQuantity !== receivedQuantity) {
    flags.push({
      code: "invoice_quantity_mismatch",
      severity: "discrepancy",
      message: `Invoiced ${invoicedQuantity} units while ${receivedQuantity} units were received.`,
    });
  }

  if (overbilledPaise > 0) {
    flags.push({
      code: "invoice_amount_mismatch",
      severity: "discrepancy",
      message: `Invoiced total (${formatINR(invoicedTotalPaise)}) exceeds PO total (${formatINR(input.poTotalPaise)}) by ${formatINR(overbilledPaise)}.`,
    });
  } else if (
    invoicedTotalPaise > 0 &&
    inspectedQuantity > 0 &&
    invoicedTotalPaise > acceptedValuePaise
  ) {
    flags.push({
      code: "invoice_exceeds_accepted",
      severity: "discrepancy",
      message: `Invoiced total (${formatINR(invoicedTotalPaise)}) exceeds prorated accepted goods value (${formatINR(acceptedValuePaise)}) by ${formatINR(invoicedTotalPaise - acceptedValuePaise)}.`,
    });
  }

  const hasDelay = input.deliveries.some(
    (d) =>
      d.delayReported ||
      (input.promisedDeliveryDate !== null &&
        d.receivedQuantity > 0 &&
        d.actualDeliveryDate > input.promisedDeliveryDate),
  );
  if (hasDelay) {
    flags.push({
      code: "delayed_delivery",
      severity: "warning",
      message: "Delivery slipped past the promised schedule or a delay was reported.",
    });
  }

  let status: ReconciliationStatus = "matched";
  if (!hasAnyRecord) {
    status = "matched";
  } else if (flags.some((f) => f.severity === "discrepancy") || flags.length > 0) {
    status = input.alreadyResolved ? "resolved" : "discrepancy_open";
  }

  return {
    status,
    orderedQuantity: input.poQuantity,
    receivedQuantity,
    outstandingQuantity,
    inspectedQuantity,
    acceptedQuantity,
    defectiveQuantity,
    invoicedQuantity,
    poTotalPaise: input.poTotalPaise,
    invoicedTotalPaise,
    acceptedValuePaise,
    overbilledPaise,
    flags,
  };
}

export function buildDelaySuggestions(input: {
  outstandingQuantity: number;
  unit: string;
  alternativeQuotesCount: number;
  promisedDeliveryDate: string | null;
}): string[] {
  const suggestions: string[] = [];
  if (input.outstandingQuantity > 0) {
    suggestions.push(
      `Request an immediate partial shipment for ready stock (${input.outstandingQuantity.toLocaleString("en-IN")} ${input.unit} outstanding).`,
    );
  }
  suggestions.push(
    input.promisedDeliveryDate
      ? `Lock a written revised delivery commitment date (original target ${input.promisedDeliveryDate}).`
      : "Lock a written revised delivery commitment date with the supplier.",
  );
  if (input.alternativeQuotesCount > 0) {
    suggestions.push(
      `Review ${input.alternativeQuotesCount} alternative quoted supplier${
        input.alternativeQuotesCount === 1 ? "" : "s"
      } on this requirement if the delay threatens operations.`,
    );
  }
  suggestions.push(
    "Escalate to workspace owner if penalties, cancellation, or split sourcing are required.",
  );
  return suggestions;
}

export function computeVerifiedSupplierMetrics(input: {
  deliveries: Array<{
    receivedQuantity: number;
    actualDeliveryDate: string;
    promisedDeliveryDate: string | null;
    delayReported: boolean;
  }>;
  inspections: Array<{
    inspectedQuantity: number;
    acceptedQuantity: number;
    defectiveQuantity: number;
  }>;
  completedOrderCount: number;
}): VerifiedSupplierMetrics {
  const measured = input.deliveries.filter(
    (d) => d.receivedQuantity > 0 && d.promisedDeliveryDate !== null,
  );
  const onTimeDeliveries = measured.filter(
    (d) => d.actualDeliveryDate <= (d.promisedDeliveryDate as string),
  ).length;
  const totalDelayDays = measured.reduce(
    (sum, d) =>
      sum + Math.max(0, diffDays(d.promisedDeliveryDate as string, d.actualDeliveryDate)),
    0,
  );
  const delayedReportsCount = input.deliveries.filter((d) => d.delayReported).length;

  const inspectedUnits = input.inspections.reduce(
    (sum, i) => sum + i.inspectedQuantity,
    0,
  );
  const acceptedUnits = input.inspections.reduce(
    (sum, i) => sum + i.acceptedQuantity,
    0,
  );
  const defectiveUnits = input.inspections.reduce(
    (sum, i) => sum + i.defectiveQuantity,
    0,
  );

  return {
    measuredDeliveries: measured.length,
    onTimeDeliveries,
    onTimeDeliveryRate:
      measured.length === 0
        ? null
        : Math.round((onTimeDeliveries / measured.length) * 100),
    averageDelayDays:
      measured.length === 0
        ? null
        : Math.round((totalDelayDays / measured.length) * 10) / 10,
    delayedReportsCount,
    inspectedUnits,
    acceptedUnits,
    defectiveUnits,
    defectRateBp:
      inspectedUnits === 0 ? null : roundHalfUp(defectiveUnits * 10_000, inspectedUnits),
    completedOrderCount: input.completedOrderCount,
  };
}

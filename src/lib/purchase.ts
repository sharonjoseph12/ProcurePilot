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
    | "uninspected_receipts";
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

  let status: ReconciliationStatus = "matched";
  if (!hasAnyRecord) {
    status = "matched";
  } else if (flags.some((f) => f.severity === "discrepancy")) {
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

export function computeVerifiedSupplierMetrics(input: {
  inspections: Array<{
    inspectedQuantity: number;
    acceptedQuantity: number;
    defectiveQuantity: number;
  }>;
  completedOrderCount: number;
}): VerifiedSupplierMetrics {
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
    inspectedUnits,
    acceptedUnits,
    defectiveUnits,
    defectRateBp:
      inspectedUnits === 0 ? null : roundHalfUp(defectiveUnits * 10_000, inspectedUnits),
    completedOrderCount: input.completedOrderCount,
  };
}

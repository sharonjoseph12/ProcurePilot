import { describe, expect, it } from "vitest";
import {
  buildDelaySuggestions,
  computeInvoiceTotal,
  computeVerifiedSupplierMetrics,
  formatPoNumber,
  reconcilePurchaseOrder,
} from "@/lib/purchase";

describe("formatPoNumber and computeInvoiceTotal", () => {
  it("formats padded PO numbers and exact integer invoice totals", () => {
    expect(formatPoNumber(2026, 7)).toBe("PO-2026-0007");
    expect(computeInvoiceTotal(1950, 28_000, 2_730_000, 300_000)).toBe(57_630_000);
  });
});

describe("reconcilePurchaseOrder", () => {
  it("flags PRD 6.11 mismatch scenario (2000 ordered, 1950 received, 37 defective, 2000 invoiced)", () => {
    const result = reconcilePurchaseOrder({
      poQuantity: 2_000,
      poTotalPaise: 56_000_000,
      poStatus: "partially_delivered",
      promisedDeliveryDate: "2026-12-20",
      deliveries: [
        {
          receivedQuantity: 1_950,
          actualDeliveryDate: "2026-12-19",
          delayReported: false,
        },
      ],
      inspections: [
        {
          inspectedQuantity: 1_950,
          acceptedQuantity: 1_913,
          defectiveQuantity: 37,
        },
      ],
      invoices: [
        {
          invoicedQuantity: 2_000,
          invoicedTotalPaise: 56_000_000,
        },
      ],
    });

    expect(result.status).toBe("discrepancy_open");
    expect(result.outstandingQuantity).toBe(50);
    expect(result.defectiveQuantity).toBe(37);
    const codes = result.flags.map((f) => f.code);
    expect(codes).toContain("missing_quantity");
    expect(codes).toContain("defective_goods");
    expect(codes).toContain("invoice_quantity_mismatch");
    expect(codes).toContain("invoice_exceeds_accepted");
  });

  it("matches cleanly when ordered, received, accepted, and invoiced align on time", () => {
    const result = reconcilePurchaseOrder({
      poQuantity: 2_000,
      poTotalPaise: 56_000_000,
      poStatus: "completed",
      promisedDeliveryDate: "2026-12-20",
      deliveries: [
        {
          receivedQuantity: 2_000,
          actualDeliveryDate: "2026-12-18",
          delayReported: false,
        },
      ],
      inspections: [
        {
          inspectedQuantity: 2_000,
          acceptedQuantity: 2_000,
          defectiveQuantity: 0,
        },
      ],
      invoices: [
        {
          invoicedQuantity: 2_000,
          invoicedTotalPaise: 56_000_000,
        },
      ],
    });

    expect(result.status).toBe("matched");
    expect(result.flags).toHaveLength(0);
    expect(result.overbilledPaise).toBe(0);
  });

  it("respects resolved status when discrepancies have been addressed", () => {
    const result = reconcilePurchaseOrder({
      poQuantity: 100,
      poTotalPaise: 1_000_000,
      poStatus: "partially_delivered",
      promisedDeliveryDate: "2026-12-10",
      deliveries: [
        {
          receivedQuantity: 90,
          actualDeliveryDate: "2026-12-12",
          delayReported: true,
        },
      ],
      inspections: [
        { inspectedQuantity: 90, acceptedQuantity: 90, defectiveQuantity: 0 },
      ],
      invoices: [{ invoicedQuantity: 90, invoicedTotalPaise: 900_000 }],
      alreadyResolved: true,
    });

    expect(result.status).toBe("resolved");
    expect(result.flags.some((f) => f.code === "delayed_delivery")).toBe(true);
  });

  it("reports warnings without blocking completion when no discrepancy exists", () => {
    const result = reconcilePurchaseOrder({
      poQuantity: 100,
      poTotalPaise: 1_000_000,
      poStatus: "partially_delivered",
      promisedDeliveryDate: "2026-12-10",
      deliveries: [
        {
          receivedQuantity: 100,
          actualDeliveryDate: "2026-12-11",
          delayReported: false,
        },
      ],
      inspections: [
        { inspectedQuantity: 100, acceptedQuantity: 100, defectiveQuantity: 0 },
      ],
      invoices: [{ invoicedQuantity: 100, invoicedTotalPaise: 1_000_000 }],
    });

    expect(result.status).toBe("matched");
    expect(result.flags).toMatchObject([{ code: "delayed_delivery", severity: "warning" }]);
  });
});

describe("buildDelaySuggestions and computeVerifiedSupplierMetrics", () => {
  it("provides concrete recovery actions for delayed POs", () => {
    const suggestions = buildDelaySuggestions({
      outstandingQuantity: 500,
      unit: "pcs",
      alternativeQuotesCount: 2,
      promisedDeliveryDate: "2026-12-15",
    });
    expect(suggestions.some((s) => s.includes("500 pcs"))).toBe(true);
    expect(suggestions.some((s) => s.includes("2 alternative quoted suppliers"))).toBe(true);
  });

  it("keeps unmeasured delivery/defect metrics null until verified outcomes exist", () => {
    const empty = computeVerifiedSupplierMetrics({
      deliveries: [],
      inspections: [],
      completedOrderCount: 0,
    });
    expect(empty.onTimeDeliveryRate).toBeNull();
    expect(empty.defectRateBp).toBeNull();

    const measured = computeVerifiedSupplierMetrics({
      deliveries: [
        {
          receivedQuantity: 1000,
          actualDeliveryDate: "2026-12-10",
          promisedDeliveryDate: "2026-12-12",
          delayReported: false,
        },
        {
          receivedQuantity: 1000,
          actualDeliveryDate: "2026-12-15",
          promisedDeliveryDate: "2026-12-12",
          delayReported: true,
        },
      ],
      inspections: [
        { inspectedQuantity: 2000, acceptedQuantity: 1963, defectiveQuantity: 37 },
      ],
      completedOrderCount: 1,
    });
    expect(measured.measuredDeliveries).toBe(2);
    expect(measured.onTimeDeliveries).toBe(1);
    expect(measured.onTimeDeliveryRate).toBe(50);
    expect(measured.averageDelayDays).toBe(1.5);
    expect(measured.defectRateBp).toBe(185); // 37/2000 = 1.85%
  });
});

import { describe, expect, it } from "vitest";
import {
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
    expect(result.flags.some((f) => f.message.includes("schedule"))).toBe(false);
  });

  it("ignores arrival timing when quantities and totals match", () => {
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
    expect(result.flags).toEqual([]);
  });
});

describe("computeVerifiedSupplierMetrics", () => {
  it("keeps unmeasured defect metrics null until verified outcomes exist", () => {
    const empty = computeVerifiedSupplierMetrics({
      inspections: [],
      completedOrderCount: 0,
    });
    expect(empty.defectRateBp).toBeNull();

    const measured = computeVerifiedSupplierMetrics({
      inspections: [
        { inspectedQuantity: 2000, acceptedQuantity: 1963, defectiveQuantity: 37 },
      ],
      completedOrderCount: 1,
    });
    expect(measured.defectRateBp).toBe(185); // 37/2000 = 1.85%
  });
});

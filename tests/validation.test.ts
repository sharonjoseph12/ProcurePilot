import { describe, expect, it } from "vitest";
import { deliverySchema, requirementSchema } from "@/lib/validation";

describe("calendar date validation", () => {
  it("rejects rolled-over dates and accepts real leap days", () => {
    const base = { title: "Cotton", productName: "Cotton", quantity: "10" };
    expect(requirementSchema.safeParse({ ...base, deliveryBy: "2024-02-31" }).success).toBe(false);
    expect(requirementSchema.safeParse({ ...base, deliveryBy: "2024-02-29" }).success).toBe(true);
  });

  it("rejects an impossible required delivery date", () => {
    const base = { poId: "po", receivedQuantity: "1", delayReported: "true" };
    expect(deliverySchema.safeParse({ ...base, actualDeliveryDate: "2026-04-31" }).success).toBe(false);
    expect(deliverySchema.safeParse({ ...base, actualDeliveryDate: "2026-04-30" }).success).toBe(true);
  });
});

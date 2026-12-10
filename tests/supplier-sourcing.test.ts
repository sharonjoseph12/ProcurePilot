import { describe, expect, it } from "vitest";
import { findSourcingSuppliers } from "@/lib/supplier-sourcing";

const directory = [
  { id: "general", name: "Asha Trading", categories: "", city: "Nashik", state: "Maharashtra" },
  { id: "category", name: "Box Company", categories: "Tape, Kraft Boxes", city: "Pune", state: "Maharashtra" },
  { id: "history", name: "Western Packaging", categories: "Packaging", city: "Pune", state: "Maharashtra" },
  { id: "contacted", name: "Contacted Supplier", categories: "Boxes", city: "Pune", state: "Maharashtra" },
];
const orders = [{ supplierId: "history", count: 2, firstIssuedAt: "2026-09-01", lastIssuedAt: "2026-10-19" }];

describe("supplier sourcing", () => {
  it("orders historical matches above categories and keeps other suppliers available", () => {
    const results = findSourcingSuppliers(directory, orders, new Set(["contacted"]), "Kraft box", "");
    expect(results.map(({ id }) => id)).toEqual(["history", "category", "general"]);
    expect(results[0]?.orderHistory).toEqual(orders[0]);
    expect(results[1]?.matchingCategory).toBe("Kraft Boxes");
    expect(results[2]).toMatchObject({ matchingCategory: null, orderHistory: null });
  });

  it("searches across fields and compares categories at word boundaries", () => {
    const results = findSourcingSuppliers(directory, orders, new Set(), "box", " pUnE kraft ");
    expect(results.map(({ id }) => id)).toEqual(["category"]);
    expect(results[0]?.matchingCategory).toBe("Kraft Boxes");
    expect(findSourcingSuppliers(directory, orders, new Set(), "box", "Delhi")).toEqual([]);
    expect(findSourcingSuppliers(directory, [], new Set(), "pack", "")[0]?.matchingCategory).toBeNull();
  });

  it("keeps alphabetic ties and ignores empty product keys", () => {
    expect(findSourcingSuppliers(directory, [], new Set(), "", "").map(({ id }) => id))
      .toEqual(["general", "category", "contacted", "history"]);
  });
});

import { normalizeProductKey } from "./money";

type DirectorySupplier = {
  id: string;
  name: string;
  categories: string;
  city: string;
  state: string;
};

export type SourcingOrderHistory = {
  supplierId: string;
  count: number;
  firstIssuedAt: string;
  lastIssuedAt: string;
};

export function findSourcingSuppliers(
  directory: DirectorySupplier[],
  orders: SourcingOrderHistory[],
  contactedIds: ReadonlySet<string>,
  productName: string,
  search: string,
) {
  const product = normalizeProductKey(productName);
  const terms = search.normalize("NFKC").trim().toLowerCase().split(/\s+/).filter(Boolean);
  const orderBySupplier = new Map(orders.map((order) => [order.supplierId, order]));

  return directory
    .filter((supplier) => {
      if (contactedIds.has(supplier.id)) return false;
      const searchable = [supplier.name, supplier.categories, supplier.city, supplier.state]
        .join(" ").normalize("NFKC").toLowerCase();
      return terms.every((term) => searchable.includes(term));
    })
    .map((supplier) => {
      const matchingCategory = product
        ? supplier.categories.split(/[,;\n]/).map((category) => category.trim()).find((category) => {
            const key = normalizeProductKey(category);
            return key && (` ${key} `.includes(` ${product} `) || ` ${product} `.includes(` ${key} `));
          })
        : undefined;
      return {
        ...supplier,
        matchingCategory: matchingCategory ?? null,
        orderHistory: orderBySupplier.get(supplier.id) ?? null,
      };
    })
    .sort((a, b) =>
      Number(Boolean(b.orderHistory)) - Number(Boolean(a.orderHistory)) ||
      Number(Boolean(b.matchingCategory)) - Number(Boolean(a.matchingCategory)) ||
      a.name.localeCompare(b.name, "en-IN") ||
      a.id.localeCompare(b.id, "en-IN"),
    );
}

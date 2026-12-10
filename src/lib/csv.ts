import { paiseToRupeeInput } from "./format";

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (typeof value === "string" && FORMULA_PREFIX.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export type PurchaseOrderCsvRow = {
  poNumber: string;
  status: string;
  supplierName: string;
  supplierGstin?: string;
  productName: string;
  quantity: number;
  unit: string;
  unitPricePaise: number;
  gstPaise: number;
  totalPaise: number;
  promisedDeliveryDate: string | null;
  receivedQuantity: number | null;
  defectiveQuantity: number | null;
  invoicedQuantity: number | null;
  invoicedTotalPaise: number | null;
  reconciliationStatus: string | null;
  paymentTerms: string;
  createdAt: string;
};

const HEADERS = [
  "PO Number",
  "Status",
  "Supplier",
  "Supplier GSTIN",
  "Product",
  "Quantity",
  "Unit",
  "Unit Price (INR)",
  "GST (INR)",
  "PO Total (INR)",
  "PO Total (Paise)",
  "Promised Delivery",
  "Received Qty",
  "Defective Qty",
  "Invoiced Qty",
  "Invoiced Total (INR)",
  "Invoiced Total (Paise)",
  "Reconciliation",
  "Payment Terms",
  "Created At",
];

export function buildPurchaseOrdersCsv(rows: PurchaseOrderCsvRow[]): string {
  const lines = [HEADERS.map(escapeCsvCell).join(",")];
  for (const row of rows) {
    const cells = [
      row.poNumber,
      row.status,
      row.supplierName,
      row.supplierGstin ?? "",
      row.productName,
      row.quantity,
      row.unit,
      paiseToRupeeInput(row.unitPricePaise),
      paiseToRupeeInput(row.gstPaise),
      paiseToRupeeInput(row.totalPaise),
      row.totalPaise,
      row.promisedDeliveryDate ?? "",
      row.receivedQuantity ?? 0,
      row.defectiveQuantity ?? 0,
      row.invoicedQuantity ?? 0,
      paiseToRupeeInput(row.invoicedTotalPaise ?? 0),
      row.invoicedTotalPaise ?? 0,
      row.reconciliationStatus ?? "matched",
      row.paymentTerms,
      row.createdAt,
    ];
    lines.push(cells.map(escapeCsvCell).join(","));
  }
  return `${lines.join("\r\n")}\r\n`;
}

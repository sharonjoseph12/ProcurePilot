# Feature Specification: Printable Purchase Orders & Accounting CSV Export

**Feature Branch**: `006-po-print-export`  
**Created**: 2026-12-05  
**Status**: Active  
**Input**: Enable MSMEs to print/save formal GST purchase orders directly from `/app/orders/[id]` and download a formula-injection-safe, tenant-scoped Purchase Order & Four-Way Reconciliation CSV register via `/api/orders/export`.

## User Scenarios & Testing

1. **Print / Save PDF of Purchase Order**
   - On `/app/orders/[id]`, clicking `Print / Save PDF` invokes the browser's print dialog cleanly.
   - `@media print` hides sidebar navigation, interactive disclosures, and workflow action buttons while preserving formal PO header, buyer & supplier GSTIN, explicit INR unit price, GST breakdown, freight/extras, total, promised delivery, and payment/quality terms on clean white paper.

2. **Formula-Safe Tenant-Scoped CSV Export**
   - Authenticated workspace members can click `Export CSV` on `/app/orders` (`GET /api/orders/export`).
   - Unauthenticated requests receive HTTP `401`. Authenticated requests return UTF-8 CSV containing `org_id`-scoped POs with supplier, product, quantities, INR rupee & integer paise amounts, delivery/inspection/invoice reconciliation figures, status, and audit logging (`po.export_csv`).
   - Spreadsheet formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) are sanitized with a leading `'` to prevent CSV injection attacks.

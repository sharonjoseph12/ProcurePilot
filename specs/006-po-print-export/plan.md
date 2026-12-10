# Implementation Plan: Printable PO & Safe CSV Export

**Spec**: `specs/006-po-print-export/spec.md`

- `src/lib/csv.ts`: pure RFC-4180 CSV serializer + formula-injection neutralizer (`escapeCsvCell`) + `buildPurchaseOrdersCsv`.
- `src/app/api/orders/export/route.ts`: authenticated (`getSessionUser()` -> `401`), `org_id`-scoped `GET` route writing an audit entry (`po.export_csv`) and returning `text/csv; charset=utf-8` with `Content-Disposition: attachment` and `Cache-Control: no-store`.
- `src/components/print-button.tsx`: minimal `"use client"` button invoking `window.print()`.
- `src/app/globals.css`: `@media print` stylesheet rules hiding `.sidebar`, `.no-print`, buttons, and collapsed/form `<details class="disclosure">` cleanly.
- `src/app/(app)/app/orders/page.tsx` & `src/app/(app)/app/orders/[id]/page.tsx`: expose `Export CSV` and `Print / Save PDF` controls cleanly using existing `#14201A` / `#F4F1E9` design tokens.

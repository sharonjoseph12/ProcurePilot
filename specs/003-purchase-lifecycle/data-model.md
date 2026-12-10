# Data Model: Purchase Lifecycle and Memory

All new tables use text UUID primary keys, UTC ISO-8601 timestamps, and integer paise for money.
Every table carries `org_id`; every query filters by it.

## purchase_orders

| Column | Type | Notes |
|---|---|---|
| id | text PK | UUID |
| org_id | text FK organizations | indexed |
| negotiation_id | text FK negotiations | unique (`po_negotiation_idx`) |
| requirement_id | text FK requirements | indexed |
| supplier_id | text FK suppliers | indexed |
| po_number | text | unique per org (`po_org_number_idx`), e.g. `PO-2026-0001` |
| status | text | `draft` \| `awaiting_approval` \| `sent` \| `acknowledged` \| `partially_delivered` \| `completed` \| `cancelled` |
| product_name | text | snapshot from requirement |
| product_key | text | snapshot for price memory |
| specs | text | default `""` |
| quantity | integer | > 0 |
| unit | text | |
| unit_price_paise | integer | > 0 |
| gst_rate_bp | integer | 0–2800 |
| gst_included | integer | 0/1 |
| transport_paise | integer | >= 0 total |
| packaging_paise | integer | >= 0 total |
| other_paise | integer | >= 0 total |
| gst_paise | integer | computed via `computeLandedCost` |
| total_paise | integer | landed total in paise |
| landed_unit_paise | integer | landed unit cost in paise |
| payment_terms | text | default `""` |
| quality_terms | text | default `""` |
| delivery_location | text | default `""` |
| promised_delivery_date | text | nullable `YYYY-MM-DD` |
| notes | text | default `""` |
| approved_by | text FK users | nullable |
| approved_at | text | nullable UTC |
| issued_at | text | nullable UTC |
| acknowledged_at | text | nullable UTC |
| completed_at | text | nullable UTC |
| created_by | text FK users | |
| created_at, updated_at | text | UTC |

## deliveries

| Column | Type | Notes |
|---|---|---|
| id | text PK | UUID |
| org_id | text FK organizations | indexed |
| po_id | text FK purchase_orders | indexed |
| expected_quantity | integer | >= 0 |
| received_quantity | integer | >= 0 (0 allowed when logging delay notice) |
| actual_delivery_date | text | `YYYY-MM-DD` (receipt date or notice date) |
| status | text | `received` \| `partial` \| `delayed` |
| delay_reported | integer | 0/1 |
| revised_delivery_date | text | nullable `YYYY-MM-DD` |
| notes | text | default `""` |
| recorded_by | text FK users | |
| created_at | text | UTC |

## inspections

| Column | Type | Notes |
|---|---|---|
| id | text PK | UUID |
| org_id | text FK organizations | indexed |
| po_id | text FK purchase_orders | indexed |
| delivery_id | text FK deliveries | nullable |
| inspected_quantity | integer | > 0 |
| accepted_quantity | integer | >= 0 |
| defective_quantity | integer | >= 0; invariant `accepted + defective <= inspected` |
| status | text | `passed` \| `partial_pass` \| `failed` |
| defect_notes | text | default `""` |
| inspector_name | text | default `""` |
| inspected_at | text | `YYYY-MM-DD` |
| created_by | text FK users | |
| created_at | text | UTC |

## invoices

| Column | Type | Notes |
|---|---|---|
| id | text PK | UUID |
| org_id | text FK organizations | indexed |
| po_id | text FK purchase_orders | indexed |
| supplier_id | text FK suppliers | |
| invoice_number | text | trimmed uppercase; unique per `(org_id, supplier_id, invoice_number)` |
| invoice_date | text | `YYYY-MM-DD` |
| invoiced_quantity | integer | > 0 |
| invoiced_unit_paise | integer | > 0 |
| invoiced_tax_paise | integer | >= 0 |
| invoiced_extras_paise | integer | >= 0 |
| invoiced_total_paise | integer | > 0 |
| notes | text | default `""` |
| created_by | text FK users | |
| created_at | text | UTC |

## reconciliations

| Column | Type | Notes |
|---|---|---|
| id | text PK | UUID |
| org_id | text FK organizations | indexed |
| po_id | text FK purchase_orders | unique (`reconciliations_po_idx`) |
| status | text | `matched` \| `discrepancy_open` \| `resolved` |
| ordered_quantity | integer | |
| received_quantity | integer | |
| accepted_quantity | integer | |
| defective_quantity | integer | |
| invoiced_quantity | integer | |
| po_total_paise | integer | |
| invoiced_total_paise | integer | |
| overbilled_paise | integer | `max(0, invoiced_total_paise - po_total_paise)` |
| flags_json | text | JSON array of discrepancy objects `{ code, severity, message }` |
| resolution_note | text | default `""` |
| resolved_by | text FK users | nullable |
| resolved_at | text | nullable UTC |
| updated_at | text | UTC |

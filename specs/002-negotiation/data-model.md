# Data Model: Negotiation Intelligence

**Feature**: `specs/002-negotiation`
**Date**: 2026-12-05

All money is integer paise. GST is basis points (0–2800). Every table carries `org_id` and every
query filters it.

## `negotiations`

One supplier conversation for one requirement, anchored to the source quote.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | text PK | |
| `org_id` | text FK organizations | cascade delete |
| `requirement_id` | text FK requirements | cascade delete |
| `supplier_id` | text FK suppliers | cascade delete |
| `quote_id` | text FK quotes | source quote at start; unique, one negotiation per quote |
| `status` | text | `active`, `pending_approval`, `agreed`, `walked_away`, `rejected` |
| `target_unit_paise` | integer | buyer target snapshot; defaults from strategy at start |
| `max_unit_paise` | integer nullable | walk-away snapshot; null means no hard unit-price cap |
| `opening_unit_paise` | integer | opening-offer snapshot |
| `current_actor` | text | `buyer` or `supplier`, whose turn it is |
| `current_unit_price_paise` | integer | latest effective unit price |
| `current_gst_rate_bp` | integer | 0–2800, fixed from the source quote |
| `current_gst_included` | integer boolean | fixed from the source quote |
| `current_transport_paise` | integer | total, not per unit |
| `current_packaging_paise` | integer | total |
| `current_other_paise` | integer | total |
| `current_gst_paise` | integer | computed |
| `current_landed_total_paise` | integer | computed |
| `current_landed_unit_paise` | integer | computed |
| `current_delivery_days` | integer nullable | |
| `current_payment_terms` | text default `""` | |
| `current_credit_days` | integer nullable | parsed from payment terms when absent |
| `current_moq` | integer nullable | |
| `round_count` | integer default 0 | sequential ledger length |
| `submitted_by` / `submitted_at` | text nullable FK users / text nullable | set when routed to owner approval |
| `approved_by` / `approved_at` | text nullable FK users / text nullable | set on final agreement |
| `override_reason` | text default `""` | required when an owner approves above walk-away |
| `outcome_note` | text default `""` | walk-away/rejection reason or approval note |
| `created_by` | text FK users | |
| `created_at` / `updated_at` | text | |

Indexes: unique `(quote_id)`; `(org_id, requirement_id)`, `(org_id, supplier_id)`,
`(org_id, status)`.

## `negotiation_rounds`

Every recorded offer, counteroffer, and note, in order.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | text PK | |
| `org_id` | text FK organizations | cascade delete |
| `negotiation_id` | text FK negotiations | cascade delete |
| `round_number` | integer | sequential per negotiation |
| `actor` | text | `buyer` or `supplier` |
| `kind` | text | `counteroffer`, `supplier_offer`, or `note` |
| `unit_price_paise` | integer | |
| `gst_rate_bp` | integer | 0–2800 |
| `gst_included` | integer boolean | |
| `transport_paise` | integer | total, not per unit |
| `packaging_paise` | integer | total |
| `other_paise` | integer | total |
| `gst_paise` | integer | computed |
| `landed_total_paise` | integer | computed |
| `landed_unit_paise` | integer | computed |
| `delivery_days` | integer nullable | |
| `payment_terms` | text default `""` | |
| `credit_days` | integer nullable | |
| `moq` | integer nullable | |
| `quality_terms` | text default `""` | |
| `message` | text default `""` | supplier wording or buyer message |
| `rationale` | text default `""` | buyer's counteroffer rationale |
| `created_by` | text FK users | |
| `created_at` | text | |

Indexes: `(org_id, negotiation_id, round_number)`; unique `(negotiation_id, round_number)`.

## Derived, not stored

- **Strategy**: target, walk-away, and opening are snapshotted on the negotiation at start. The
  reasons and evidence are recomputed on read from the stored bounds, current benchmark, and
  supplier history, so later requirement edits do not rewrite the negotiation.
- **Supplier negotiation pattern**: computed from `agreed` negotiations for the supplier:
  - completed count
  - median concession = `(source landed unit - final landed unit) / source landed unit` in bp
  - median rounds = recorded rounds per negotiation
  - term changes observed (payment terms, delivery, MOQ)
  - first and last approved date
  - `insufficient` when fewer than two completed negotiations.
- **Trade-offs**: computed on read from the latest offer's charges.
- **Simulator scenarios**: computed on read from the pattern; no persisted probabilities.

## Relationships

```
requirements 1─* negotiations 1─* negotiation_rounds
suppliers    1─* negotiations
quotes       1─1 negotiations   (source quote)
users        1─* negotiations   (created_by, submitted_by, approved_by)
```

An agreed negotiation keeps its rounds and source quote forever. Deleting a requirement cascades
its negotiations, matching Phase 1's "quotes remain as evidence until the requirement is deleted"
rule; deleting is not offered in the UI.

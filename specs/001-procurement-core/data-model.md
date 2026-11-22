# Data Model: Procurement Core

All tables use text UUID primary keys, UTC ISO-8601 timestamps, and integer paise for money.
Every business table carries `org_id`; every query filters by it.

## organizations

| Column | Type | Notes |
|---|---|---|
| id | text PK | UUID |
| name | text | required |
| industry | text | optional |
| city | text | optional |
| state | text | optional |
| gstin | text | optional, 15 chars when present |
| approval_threshold_paise | integer | default 0; used from Phase 2 |
| created_at | text | UTC |

## users

| Column | Type | Notes |
|---|---|---|
| id | text PK | UUID |
| org_id | text FK organizations | indexed |
| name | text | required |
| email | text | unique, lowercased |
| password_hash | text | `scrypt$N$r$p$salt$hash` |
| role | text | `owner` \| `buyer` \| `viewer` |
| created_at | text | UTC |

## sessions

| Column | Type | Notes |
|---|---|---|
| id | text PK | SHA-256 of the opaque cookie token |
| user_id | text FK users | indexed |
| expires_at | text | UTC; 30 days |
| created_at | text | UTC |

## login_attempts

| Column | Type | Notes |
|---|---|---|
| id | text PK | UUID |
| email | text | lowercased, indexed |
| created_at | text | UTC; failures older than 15 minutes are ignored |

## suppliers

| Column | Type | Notes |
|---|---|---|
| id | text PK | UUID |
| org_id | text FK | indexed |
| name | text | required |
| contact_name, phone, email | text | optional |
| city, state | text | optional |
| categories | text | comma-separated, normalized on write |
| gstin | text | optional |
| verification | text | `unverified` \| `verified` |
| notes | text | optional |
| created_at, updated_at | text | UTC |

Unique: `(org_id, lower(name))` enforced in application validation.

## requirements

| Column | Type | Notes |
|---|---|---|
| id | text PK | UUID |
| org_id | text FK | indexed |
| created_by | text FK users | |
| title | text | required |
| raw_text | text | original input |
| product_name | text | required |
| product_key | text | normalized product name, indexed with org |
| specs | text | free text |
| quantity | integer | > 0 |
| unit | text | pcs, kg, m, box, … |
| target_unit_paise | integer | optional |
| max_unit_paise | integer | optional walk-away, Phase 2 |
| delivery_by | text | date `YYYY-MM-DD` |
| delivery_location | text | optional |
| quality_notes | text | optional |
| status | text | `draft` \| `sourcing` \| `quoted` \| `negotiating` \| `approved` \| `closed` \| `cancelled` |
| created_at, updated_at | text | UTC |

Index: `(org_id, status)`, `(org_id, product_key)`.

## outreach

| Column | Type | Notes |
|---|---|---|
| id | text PK | UUID |
| org_id | text FK | indexed |
| requirement_id | text FK | indexed |
| supplier_id | text FK | indexed |
| channel | text | `whatsapp` \| `email` \| `phone` |
| message | text | generated, editable before save |
| status | text | `drafted` \| `sent` \| `responded` \| `no_response` |
| sent_at, responded_at | text | nullable |
| created_at | text | UTC |

Unique: `(requirement_id, supplier_id)` — one outreach thread per pair in Phase 1.

## quotes

| Column | Type | Notes |
|---|---|---|
| id | text PK | UUID |
| org_id | text FK | indexed |
| requirement_id | text FK | indexed |
| supplier_id | text FK | indexed |
| raw_text | text | optional source message |
| unit_price_paise | integer | > 0 |
| gst_rate_bp | integer | 0–2800 basis points |
| gst_included | integer | 0/1 |
| transport_paise | integer | total, not per unit |
| packaging_paise | integer | total |
| other_paise | integer | total |
| gst_paise | integer | computed and stored |
| landed_total_paise | integer | computed and stored |
| landed_unit_paise | integer | computed and stored |
| delivery_days | integer | optional |
| payment_terms | text | optional |
| moq | integer | optional |
| validity | text | optional date |
| specs_note | text | optional |
| created_by | text FK users | |
| created_at | text | UTC |

Index: `(org_id, requirement_id)`, `(org_id, supplier_id)`.

### Landed-cost invariant

```
base       = unit_price_paise * quantity
gst        = gst_included ? base - round(base * 10000 / (10000 + gst_rate_bp))
                          : round(base * gst_rate_bp / 10000)
landed     = base + (gst_included ? 0 : gst) + transport + packaging + other
landedUnit = round_half_up(landed / quantity)
```

`gst_paise` stores the tax component in both treatments so the UI can show it explicitly.
Rounding is half-up on non-negative integers.

## audit_log

| Column | Type | Notes |
|---|---|---|
| id | text PK | UUID |
| org_id | text FK | indexed |
| user_id | text FK users | |
| action | text | e.g. `requirement.create` |
| entity_type | text | e.g. `requirement` |
| entity_id | text | |
| detail | text | JSON string |
| created_at | text | UTC |

Append-only. No update or delete path exists in the application.

## Derived (not stored)

- **Benchmark**: computed from quotes joined to requirements with the same `(org_id, product_key)`.
  Returns count, min, p25, median, p75, max, earliest/latest date, confidence.
- **Supplier metrics**: quote count, average landed unit, response rate from outreach. Delivery and
  quality remain `null` until Phase 3 creates verified outcomes.

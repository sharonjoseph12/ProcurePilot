# Research: Purchase Lifecycle and Memory

## Decision: deterministic four-way reconciliation without automated payments

**Choice**: Compute and persist four-way reconciliation (`PurchaseOrder`, `Deliveries`, `Inspections`, `Invoices`) in a single pure module `src/lib/purchase.ts` using exact integer counts and paise, while keeping payment execution strictly out of scope (PRD §13 & §14).

**Rationale**: MSME accounts and procurement teams need exact quantity shortages, defective counts, duplicate invoice rejection, and overbilling paise deltas immediately on recording receipts, inspections, or invoices.

**Rejected**: Leaving reconciliation as an unpersisted UI calculation only. Without a persisted `reconciliations` record, dashboard alerts and resolution audit history cannot be queried reliably.

## Decision: duplicate invoice protection via unique index + explicit boundary error

**Choice**: Enforce unique `(org_id, supplier_id, invoice_number)` (normalized trimmed uppercase) on `invoices` and validate before insert so duplicate invoice numbers are rejected with a clear conflict message.

**Rationale**: PRD §6.11 requires detecting duplicate or inconsistent invoices. Catching duplicates at both the Zod/server boundary and DB index guarantees zero double-billing records.

**Rejected**: Allowing duplicate invoice numbers into the ledger and only warning in the UI.

## Decision: honest verified supplier memory feeding benchmarks and evaluation

**Choice**: Derive `onTimeDeliveryRate`, `averageDelayDays`, `defectRateBp`, and sample sizes purely from persisted `deliveries` and `inspections` rows. Keep `"Not yet measured"` whenever sample counts are zero, and avoid penalizing unmeasured suppliers against verified suppliers in `evaluateSuppliersForRequirement`. For price memory, prefer final PO landed unit prices over the originating winning quote so completed deals sharpen future benchmarks without double-counting.

**Rationale**: Upholds Constitution III (Evidence Over Scores) and PRD §6.12 while closing the Phase 3 exit criterion (*completed transactions update supplier metrics used by the next requirement*).

**Rejected**: Synthesizing composite numeric supplier scores out of missing delivery/quality fields.

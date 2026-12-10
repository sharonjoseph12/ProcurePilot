# Feature Specification: Purchase Lifecycle and Memory

**Feature Branch**: `003-purchase-lifecycle`

**Created**: 2026-12-05

**Status**: Draft

**Input**: PRD §6.9–6.12, §10, §11.1, §11.3, §11.5, §13, §15.5; Phase 3 of `docs/ROADMAP.md`

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Generate and issue policy-checked purchase orders (Priority: P1)

Once a negotiation or quote is approved, a buyer generates a structured purchase order carrying all agreed quantities, prices, tax treatment, freight/packaging charges, payment terms, quality requirements, and promised delivery date, then advances it through controlled issuance and supplier acknowledgement.

**Why this priority**: Purchase orders turn negotiated agreements into binding operational records that anchor all delivery, inspection, and invoice checks.

**Independent Test**: Approve a negotiation on a requirement, generate a PO from the approved agreement, verify all buyer/supplier/commercial terms match the agreement in integer paise, issue/approve it according to the organization's approval threshold, and mark it acknowledged.

**Acceptance Scenarios**:

1. **Given** an approved (`agreed`) negotiation with no existing PO, **When** a buyer or owner generates a purchase order, **Then** a `draft` PO is created with a unique sequential order number, exact agreed integer-paise amounts, and promised delivery date.
2. **Given** a `draft` PO whose landed total exceeds `approvalThresholdPaise` (when > 0), **When** a buyer submits it for issuance, **Then** the PO moves to `awaiting_approval` until an owner approves issuance to `sent`.
3. **Given** a `sent` PO, **When** supplier acknowledgement is recorded, **Then** the PO status advances to `acknowledged` and every state transition is logged in the audit trail.

---

### User Story 2 - Track deliveries, partial receipts, delays, and quality inspections (Priority: P1)

A buyer records partial or full deliveries against an issued purchase order, logs supplier-reported delays with deterministic recovery options, and records quality inspection counts (inspected, accepted, defective).

**Why this priority**: MSMEs frequently face split shipments, delivery slips, and defective batches; capturing actual delivery dates and defect counts creates the verified evidence required for reconciliation and future supplier selection.

**Acceptance Scenarios**:

1. **Given** a `sent` or `acknowledged` PO for 2,000 units, **When** a delivery receipt of 1,200 units is recorded, **Then** the PO updates to `partially_delivered` with 800 outstanding units remaining.
2. **Given** a supplier reports a delivery delay on a PO, **When** the buyer records the delay with a revised date or reason, **Then** the PO flags the delay and displays recovery suggestions (partial shipment, revised commitment, alternative quoted suppliers, or escalation).
3. **Given** goods received on a PO, **When** a buyer records a quality inspection with inspected, accepted, and defective unit counts, **Then** the counts are validated (`accepted + defective <= inspected`) and stored with timestamp and defect notes.

---

### User Story 3 - Four-way reconciliation and discrepancy reports (Priority: P1)

An accounts or procurement user records supplier invoices against a PO and reviews an automated four-way reconciliation comparing ordered quantity/price, goods received, inspected/defective units, and invoiced quantity/total—flagging missing units, defects, duplicate invoices, and overbilling.

**Why this priority**: Detecting quantity shortfalls, defective batches, and invoice overbilling before payment saves direct cash loss (PRD §3.6 & §6.11).

**Independent Test**: Create a PO for 2,000 units, record receipt of 1,950 units, record inspection with 37 defective units, enter an invoice for 2,000 units, and verify four-way reconciliation flags 50 missing units, 37 defective units, and invoice quantity/amount discrepancy.

**Acceptance Scenarios**:

1. **Given** a PO for 2,000 units with 1,950 received, 37 defective, and an invoice for 2,000 units, **When** reconciliation runs, **Then** it flags missing quantity (50 units), defective units (37), and potential invoice overbilling with exact rupee/unit differences.
2. **Given** an invoice with an invoice number already recorded for the same supplier in the organization, **When** a user attempts to record it again, **Then** the system rejects the duplicate invoice and warns the user.
3. **Given** open discrepancies, **When** an owner or buyer records a resolution note and resolves the reconciliation, **Then** the reconciliation status moves to `resolved` with an immutable audit entry and the PO can be completed once settled.

---

### User Story 4 - Verified procurement memory feeding supplier profiles and future recommendations (Priority: P2)

Completed deliveries and inspections update each supplier's verified on-time delivery rate and defect rate, replace `"Not yet measured"` only where verified data exists, feed achieved PO landed prices into product price memory, and inform supplier ranking on subsequent requirements.

**Why this priority**: Closes the intelligence loop promised in PRD §6.12 and Roadmap Phase 3 ("ProcurePilot becomes better at purchasing every time a business completes a transaction").

**Independent Test**: Complete a PO with on-time/late delivery and inspection outcomes for Supplier A, then inspect Supplier A's profile (showing exact measured on-time % and defect %), create a new requirement for the same product, and verify Supplier Evaluation displays Supplier A's verified delivery/defect metrics while keeping unmeasured suppliers neutral.

**Acceptance Scenarios**:

1. **Given** a supplier has at least one delivery with a promised and actual delivery date, **When** the supplier profile renders, **Then** `On-time delivery` displays the exact percentage and sample count instead of `"Not yet measured"`.
2. **Given** a supplier has at least one quality inspection, **When** the supplier profile renders, **Then** `Defect rate` displays the exact percentage and defective/inspected ratio instead of `"Not yet measured"`.
3. **Given** a supplier has no recorded deliveries or inspections, **When** evaluating suppliers on a requirement, **Then** unmeasured metrics remain labelled `"Not yet measured"` and are never penalized against verified competitors.
4. **Given** issued/completed POs for a product key, **When** price memory computes benchmarks for a new requirement on that product, **Then** achieved PO landed unit costs are included in the historical price evidence without double-counting the underlying winning quote.

### Edge Cases

- Generating a second PO for the same agreed negotiation is prevented; users are routed to the existing PO.
- Recording receipts or invoices on a `draft` or `cancelled` PO is rejected.
- Recording `accepted + defective > inspected` or negative quantities/amounts is rejected at the server boundary.
- Viewers can read POs, deliveries, inspections, invoices, and reconciliation reports, but cannot create or mutate any lifecycle record.
- Cross-organization access to any PO, delivery, inspection, invoice, or reconciliation returns not found / forbidden.
- When `promisedDeliveryDate` is not set on a PO, deliveries still count toward received quantity without fabricating an on-time delivery rate.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST generate at most one purchase order per agreed negotiation, copying organization, supplier, product, quantity, unit, agreed unit price, GST treatment, freight/packaging/other charges, landed total/unit, payment terms, quality terms, and promised delivery date.
- **FR-002**: System MUST enforce purchase order lifecycle transitions (`draft`, `awaiting_approval`, `sent`, `acknowledged`, `partially_delivered`, `completed`, `cancelled`), gating totals above `approvalThresholdPaise` (when > 0) behind `owner` approval.
- **FR-003**: System MUST record delivery receipts (including partial deliveries with cumulative received quantity) and supplier-reported delays (with revised dates and deterministic recovery options).
- **FR-004**: System MUST record quality inspections validating `inspectedQuantity > 0` and `acceptedQuantity + defectiveQuantity <= inspectedQuantity`.
- **FR-005**: System MUST record supplier invoices in integer paise and reject duplicate `(supplier_id, invoice_number)` submissions within the organization.
- **FR-006**: System MUST compute and persist four-way reconciliation across Purchase Order, Goods Received, Quality Inspection, and Supplier Invoice(s), flagging quantity shortages, over-receipts, defects, invoice quantity/amount mismatches, delayed deliveries, and uninspected receipts.
- **FR-007**: System MUST calculate verified supplier metrics strictly from persisted delivery and inspection records (`onTimeDeliveryRate`, `averageDelayDays`, `defectRateBp`, sample counts) and continue displaying `"Not yet measured"` when sample counts are zero.
- **FR-008**: System MUST feed verified PO landed unit costs into product price memory (without double-counting the originating winning quote) and incorporate verified delivery/defect metrics into supplier evaluation on new requirements without penalizing unmeasured suppliers.
- **FR-009**: System MUST surface active POs, expected/delayed deliveries, and open reconciliation alerts on the Overview dashboard and provide a dedicated Purchase & Reconciliation view (`/app/orders`).
- **FR-010**: System MUST scope all Phase 3 reads and writes by `org_id`, enforce `owner`/`buyer` mutation permissions, and record an audit log entry inside every transaction.

### Key Entities

- **PurchaseOrder**: An issued commercial commitment linked to an agreed negotiation, requirement, and supplier, tracking unique PO number, commercial amounts in integer paise, promised delivery date, status, and approval metadata.
- **Delivery**: A receipt or delay event against a PO recording received quantity, actual delivery date, delay flag, revised commitment, and notes.
- **Inspection**: A quality check against a PO (and optional delivery) tracking inspected, accepted, and defective unit counts plus inspection outcome.
- **Invoice**: A supplier billing record against a PO tracking unique invoice number, date, invoiced quantity, tax/extras/total in integer paise.
- **Reconciliation**: A persisted four-way audit summary per PO capturing mismatch flags, discrepancy amounts, resolution status, and resolver metadata.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A buyer can generate a PO from an approved negotiation, record a partial delivery, inspection, and invoice, and review the four-way reconciliation report in under 3 minutes.
- **SC-002**: 100% of four-way discrepancies (e.g., 2,000 ordered vs 1,950 received vs 37 defective vs 2,000 invoiced) are flagged deterministically with exact integer quantity and paise deltas.
- **SC-003**: 100% of duplicate supplier invoice numbers within an organization are rejected.
- **SC-004**: Supplier delivery and defect metrics update immediately upon recording deliveries/inspections and remain `"Not yet measured"` when zero verified records exist.
- **SC-005**: Cross-organization access and unauthorized buyer/viewer mutations are rejected with zero data leakage (verified by integration tests).

## Assumptions

- Invoices and delivery notes are entered via structured forms in Phase 3; PDF/image OCR extraction arrives in Phase 4.
- Payments are not automated or executed within ProcurePilot (explicitly out of scope per PRD §13 & §14).
- POs in Phase 3 cover single-line-item requirements (matching Phase 1/2 requirement structure).

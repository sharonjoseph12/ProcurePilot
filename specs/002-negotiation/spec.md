# Feature Specification: Negotiation Intelligence

**Feature Branch**: `002-negotiation`

**Created**: 2026-12-05

**Status**: Draft

**Input**: PRD §6.5–6.8, §8.4, §10, §11.1–11.4, §13, §15.4–15.5; Phase 2 of `docs/ROADMAP.md`

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Supplier-specific negotiation strategy and bounds (Priority: P1)

A buyer opens a requirement with recorded supplier quotes, starts a negotiation on a quote, and receives a supplier-specific strategy grounded in past negotiations and quotes with that supplier—including target price, walk-away limit, recommended opening offer, and observed concession patterns.

**Why this priority**: Negotiating without historical context and explicit price bounds is the central inefficiency identified in PRD §3.2; every counteroffer and approval depends on having a clear strategy and policy bounds first.

**Independent Test**: Record quotes from a supplier across two requirements, complete one negotiation with a concession, start a new negotiation with that supplier, and verify the strategy displays the observed concession history alongside target, walk-away, and opening offer.

**Acceptance Scenarios**:

1. **Given** a requirement with at least one recorded quote, **When** a buyer starts a negotiation on a quote, **Then** a negotiation record is created linking the requirement, quote, and supplier, with target unit price, walk-away limit, and recommended opening offer.
2. **Given** a supplier has fewer than two prior completed negotiations, **When** the strategy renders, **Then** historical concession patterns are explicitly labelled as insufficient supplier history and no fabricated flexibility score or success probability is shown.
3. **Given** a supplier has prior negotiations with recorded concessions or term changes, **When** the strategy renders, **Then** the workspace shows the observed count, average price concession, typical rounds, and observed freight or payment concessions.
4. **Given** a buyer adjusts the target unit price or walk-away limit, **When** they save the strategy bounds, **Then** the updated bounds govern subsequent counteroffer checks and are recorded in the audit log.

---

### User Story 2 - Multi-variable offer and counteroffer ledger (Priority: P1)

A buyer conducts multi-round negotiations with a supplier across price, freight, packaging, delivery timeline, MOQ, and payment terms—recording each buyer counteroffer and supplier revised offer in a traceable ledger with recomputed landed cost and channel-ready draft messages.

**Why this priority**: Real MSME negotiations trade off unit price against transport waivers, credit periods, MOQ, and delivery speed; tracking every round with exact landed cost prevents hidden total-cost increases.

**Independent Test**: Start a negotiation, record a buyer counteroffer lowering unit price and waiving freight, record a supplier counteroffer offering extended credit at a mid-point price, and verify each round recomputes landed unit cost, savings versus the initial quote, and generates a copyable counteroffer draft that never exposes the walk-away price.

**Acceptance Scenarios**:

1. **Given** an active negotiation, **When** a buyer records a counteroffer with unit price, freight, packaging, delivery days, payment terms, or MOQ, **Then** the round is appended to the ledger with recomputed landed total, landed unit cost, and savings versus the initial quote.
2. **Given** a buyer counteroffer round, **When** a draft message is generated for WhatsApp or email, **Then** it includes the proposed commercial terms and omits the buyer's walk-away limit.
3. **Given** a supplier responds with revised commercial terms, **When** the buyer records the supplier round, **Then** the negotiation's current effective landed cost updates and the ledger shows the concession from the initial quote.
4. **Given** a proposed offer exceeds the walk-away limit or fails validation (negative charges, zero quantity, invalid GST), **When** submitted, **Then** the system flags or blocks the invalid submission before saving.

---

### User Story 3 - Evidence-gated negotiation simulator and trade-off comparison (Priority: P2)

Before sending a counteroffer, a buyer explores alternative multi-variable trade-offs—comparing direct price cuts against freight waivers, bulk MOQ commitments, or credit extensions—with exact landed cost outcomes and without invented scenario probabilities.

**Why this priority**: Exploring trade-offs before messaging a supplier helps buyers find mutually acceptable deals when a supplier resists direct unit-price cuts.

**Independent Test**: Open a negotiation's simulator, compare at least three generated trade-off scenarios (price target, freight waiver, payment/MOQ trade-off) plus a custom what-if adjustment, verify exact landed unit costs match deterministic math, verify no unverified probability percentages appear, and load one scenario into the counteroffer composer.

**Acceptance Scenarios**:

1. **Given** an active negotiation, **When** the buyer views the negotiation simulator, **Then** distinct commercial scenarios (direct price target, freight waiver, bulk/MOQ or payment trade-off) are displayed with exact landed total, landed unit cost, and savings versus initial quote.
2. **Given** no validated historical prediction model exists, **When** the simulator renders scenarios, **Then** no scenario probability percentages are displayed and each scenario states its arithmetic and historical basis.
3. **Given** the buyer adjusts commercial variables in the custom what-if controls, **When** inputs change, **Then** landed cost and savings recompute immediately and can populate a new counteroffer draft.

---

### User Story 4 - Supplier evaluation, recommendation, and policy-gated approval (Priority: P1)

A buyer compares all competing suppliers on a requirement using their latest negotiated terms (or initial quotes), evaluates multi-factor trade-offs according to buyer priorities, and submits the selected agreement through organization approval policy before finalizing.

**Why this priority**: Phase 2 is complete only when every negotiated agreement is traceable to an approved policy and an evidence trail, fulfilling human-in-the-loop governance and giving real enforcement to the organization's approval threshold.

**Independent Test**: Negotiate with one supplier on a requirement with multiple quotes, switch evaluation priority between lowest cost and balanced/fastest delivery, verify the comparison updates using the latest negotiated offer, submit an agreement exceeding the organization's approval threshold as a buyer (resulting in pending owner approval), and approve it as an owner.

**Acceptance Scenarios**:

1. **Given** a requirement with multiple quotes where at least one has a newer negotiated offer, **When** the comparison and recommendation section renders, **Then** each supplier uses its latest effective offer, shows price vs benchmark, delivery days, payment terms, verified status, and marks unmeasured delivery/quality history as not yet measured.
2. **Given** the buyer selects a priority mode (balanced, lowest landed cost, fastest delivery, verified and terms), **When** the recommendation updates, **Then** it ranks suppliers deterministically and explains the trade-offs in plain language without penalizing suppliers lacking prior order history.
3. **Given** an organization has an approval threshold greater than zero and the selected agreement's landed total exceeds that threshold, **When** a buyer submits the agreement for approval, **Then** the agreement moves to awaiting owner approval rather than approved, and only an owner can grant final approval.
4. **Given** a selected agreement's effective landed unit cost exceeds the requirement's walk-away limit, **When** a buyer attempts to approve it, **Then** approval is blocked; an owner may finalize only with an explicit override reason recorded in the audit log.
5. **Given** an owner (or buyer within threshold and walk-away limits) approves an agreement, **When** saved, **Then** the negotiation closes as agreed, the requirement transitions to approved with the winning supplier and final terms recorded, and an immutable audit entry captures policy compliance and evidence.

### Edge Cases

- Starting a second active negotiation on the same quote is prevented; buyers continue the existing negotiation thread or reopen a stalled one.
- Negotiations on cancelled or closed requirements cannot record new rounds or approvals.
- Viewers can inspect strategies, ledgers, simulator comparisons, and recommendations, but cannot create negotiations, record rounds, or approve agreements.
- Cross-organization access to any negotiation or round ID returns not found / forbidden and leaks no supplier or pricing details.
- When target price or walk-away price is not set on the requirement, the system proposes a transparent rule-based starting target (for example, benchmark P25 or a conservative percentage below the quote) clearly labelled as a suggested starting point rather than a buyer commitment.
- Updating freight, packaging, or other charges during a round always treats them as order totals (never per-unit) and preserves the quote's GST treatment (`gst_included` and `gst_rate_bp`) unless explicitly changed.
- Supplier intelligence on the supplier profile reflects negotiation outcomes (won/agreed, closed without deal, average concession) alongside observed quote/outreach stats while keeping delivery and quality as not yet measured.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST allow owners and buyers to initiate a negotiation from any quote belonging to an active (`sourcing`, `quoted`, or `negotiating`) requirement in their organization, creating at most one negotiation per quote.
- **FR-002**: System MUST compute a supplier-specific negotiation strategy per negotiation using the organization's own historical quotes and past negotiations for that supplier and product key, disclosing sample size and explicitly marking `< 2` prior negotiations as insufficient supplier negotiation history.
- **FR-003**: System MUST maintain explicit negotiation bounds per negotiation: target unit price, walk-away (maximum acceptable) unit price, and suggested opening unit price, all stored as integer paise.
- **FR-004**: System MUST maintain an ordered, append-only ledger of negotiation rounds capturing actor (`buyer` or `supplier`), action type (`opening`, `counteroffer`, `supplier_offer`, `note`), unit price, freight, packaging, other charges, GST treatment, computed landed total and landed unit cost in integer paise, delivery days, payment terms, credit days, MOQ, commercial notes, and generated/recorded message text.
- **FR-005**: System MUST generate channel-appropriate counteroffer draft messages from the proposed terms without exposing the buyer's walk-away limit.
- **FR-006**: System MUST provide an interactive multi-variable negotiation simulator showing rule-based trade-off scenarios (price target, freight waiver, MOQ/bulk, payment terms) and live custom what-if calculations in integer paise, without displaying unvalidated probability percentages.
- **FR-007**: System MUST track negotiation status (`active`, `pending_approval`, `agreed`, `walked_away`, `rejected`) and reject invalid status transitions or edits on finalized (`agreed`, `walked_away`) negotiations.
- **FR-008**: System MUST evaluate and rank competing suppliers for a requirement using each supplier's latest effective offer (latest negotiation round if present, otherwise initial quote), supporting selectable buyer priorities and explaining trade-offs while distinguishing verified metrics from unmeasured delivery/quality history.
- **FR-009**: System MUST enforce policy gates before finalizing an agreement:
  - Agreements whose landed total exceeds `organization.approvalThresholdPaise` (when > 0) MUST require `owner` role approval; `buyer` submissions move the negotiation to `pending_approval`.
  - Agreements whose landed unit cost exceeds the negotiation's walk-away limit (when set) MUST block `buyer` approval and require an `owner` with a recorded override reason.
- **FR-010**: System MUST transition the parent requirement to `approved` upon final agreement approval, link the agreed negotiation/terms, and reject approving a second winning agreement for the same requirement while one is already approved.
- **FR-011**: System MUST surface ongoing negotiations and pending approvals on the main dashboard, provide a dedicated negotiations list and conversation workspace, and display historical negotiation outcomes and concession summaries on each supplier's profile.
- **FR-012**: System MUST scope all negotiation queries and mutations by `org_id`, enforce `owner`/`buyer` write permissions, and record an audit log entry inside the database transaction for every negotiation state change, bound update, round, and approval decision.

### Key Entities

- **Negotiation**: A commercial negotiation linked to an organization, requirement, quote, and supplier, tracking strategy bounds (`target_unit_paise`, `max_unit_paise`, `opening_unit_paise`), current effective landed cost, status (`active`, `pending_approval`, `agreed`, `walked_away`, `rejected`), policy decision metadata (`submitted_by`, `approved_by`, `override_reason`, `approved_at`), and outcome notes.
- **NegotiationRound**: An ordered event within a negotiation recording who made the offer (`buyer` or `supplier`), the multi-variable commercial terms (unit price, freight, packaging, other charges, GST, computed landed total/unit, delivery days, payment terms, credit days, MOQ), rationale/notes, and draft/received message text.
- **SupplierNegotiationSummary (Derived)**: Observed historical statistics for a supplier across closed and active negotiations (negotiation count, agreed count, average concession in paise and basis points, typical rounds, observed non-price concessions).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A buyer can start a negotiation from a quote, inspect strategy and trade-off scenarios, and record a counteroffer round with a copyable message in under 2 minutes.
- **SC-002**: 100% of round landed totals, landed unit costs, and savings deltas recompute identically in integer paise with zero floating-point drift.
- **SC-003**: 100% of negotiations with fewer than 2 prior supplier negotiations explicitly disclose insufficient supplier negotiation history and zero unvalidated probability numbers appear in the simulator.
- **SC-004**: 100% of high-value agreements exceeding an organization's non-zero approval threshold are blocked from self-approval by a `buyer` and require `owner` approval (verified by integration tests).
- **SC-005**: Every finalized agreement updates the requirement status, supplier intelligence history, and audit trail in one atomic transaction.

## Assumptions

- Outbound WhatsApp/email sending remains manual copy-paste in Phase 2; automated messaging adapters arrive in Phase 4.
- Supplier responses are entered or pasted by the buyer into the negotiation ledger; inbound webhooks arrive in Phase 4.
- Verified delivery punctuality and defect rates remain "not yet measured" until Phase 3 introduces purchase orders, goods receipts, and inspections.
- Existing `requirements.maxUnitPaise` and `organizations.approvalThresholdPaise` columns from Phase 1 serve as the initial policy inputs, with per-negotiation bounds defaulting from the requirement when created.

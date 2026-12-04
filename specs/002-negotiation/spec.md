# Feature Specification: Negotiation Intelligence

**Feature Branch**: `002-negotiation`

**Created**: 2026-12-05

**Status**: Draft

**Input**: PRD §6.5–6.7, §6.8, §13; Phase 2 of `docs/ROADMAP.md`

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See a supplier-specific strategy before talking (Priority: P1)

A buyer opens a recorded quote and sees a deterministic negotiation strategy for that supplier:
the opening offer, the target price, the walk-away price, the evidence behind each number, and
which commercial terms the supplier has conceded before.

**Why this priority**: The product's differentiator is supplier-specific negotiation intelligence.
Without an evidence-backed strategy there is nothing to negotiate against.

**Independent Test**: Add a requirement with a target and maximum price, record two quotes from
one supplier across two requirements, start a negotiation, and confirm the strategy shows target,
walk-away, opening offer, and the historical concession evidence used to derive them.

**Acceptance Scenarios**:

1. **Given** a requirement with a target unit price, **When** the buyer starts a negotiation,
   **Then** the target equals the buyer's target and the walk-away equals the buyer's maximum.
2. **Given** no buyer target but at least three landed-cost observations for the product,
   **When** the strategy renders, **Then** the target is derived from the benchmark and the
   evidence count and date range are shown.
3. **Given** fewer than three observations and no buyer target, **When** the strategy renders,
   **Then** the target is marked insufficient evidence and no number is invented.
4. **Given** a supplier with at least two completed negotiations, **When** the strategy renders,
   **Then** the supplier's observed concession and typical round count are shown with sample size.

---

### User Story 2 - Record offers and counteroffers to a final agreement (Priority: P1)

A buyer records each offer and counteroffer exchanged with a supplier, including price and the
commercial terms that matter (freight, payment terms, delivery, MOQ). ProcurePilot computes the
landed cost of every offer, blocks offers above the walk-away price, and records the final
agreement only after buyer approval.

**Why this priority**: Every negotiated agreement must be traceable to an approved policy and an
evidence trail. An unrecorded negotiation cannot be audited or learned from.

**Independent Test**: Start a negotiation, record an initial supplier offer, a buyer counteroffer,
and a supplier acceptance. Verify each offer is stored with its terms, the landed cost is computed
in integer paise, an above-walk-away offer is rejected, and the final agreement requires approval.

**Acceptance Scenarios**:

1. **Given** an open negotiation, **When** the buyer records an offer with price, freight, GST,
   delivery, and payment terms, **Then** the offer is stored with its computed landed unit cost.
2. **Given** a walk-away price, **When** a buyer counteroffer's landed unit cost exceeds it,
   **Then** the system rejects the counteroffer and explains the limit. A supplier ask above the
   limit is recorded for the trail but cannot be approved.
3. **Given** a buyer counteroffer above the target, **When** it is recorded, **Then** it is allowed
   only when at or below the walk-away; the approval policy is evaluated against the latest offer.
4. **Given** the parties agree, **When** the buyer approves the final offer, **Then** the
   negotiation is marked agreed, the approver and time are recorded, the requirement becomes
   approved, and the agreement is immutable.
5. **Given** a final total at or above the organization's approval threshold, **When** a buyer
   (not owner) submits approval, **Then** the negotiation moves to pending approval and only the
   owner can complete it.
6. **Given** a viewer, **When** they attempt to record an offer or approve, **Then** it is rejected.

---

### User Story 3 - Explore trade-offs and simulate scenarios (Priority: P2)

A buyer compares price against freight, payment terms, delivery, and MOQ, and previews plausible
negotiation scenarios built only from recorded history. Scenarios without enough evidence are
labelled as such and show no probabilities.

**Why this priority**: The best agreement is not always the lowest unit price. This story turns the
ledger into a decision aid, but it depends on the evidence from Stories 1 and 2.

**Independent Test**: Record two completed negotiations with different concession patterns, open
the simulator, and confirm the scenarios cite their evidence; with no history, confirm the
simulator says evidence is insufficient and shows no probabilities.

**Acceptance Scenarios**:

1. **Given** an offer that is above target, **When** the buyer opens trade-offs, **Then** the
   system lists alternative combinations (freight, payment terms, delivery, MOQ) with the landed
   unit cost of each and ranks them.
2. **Given** at least three completed negotiations for the supplier, **When** the simulator runs,
   **Then** it shows scenarios with the sample size and date range behind them.
3. **Given** fewer than three completed negotiations, **When** the simulator runs, **Then** it
   shows no scenario probabilities and states that evidence is insufficient.
4. **Given** a simulated outcome, **Then** it is visually distinct from a recorded offer.

### Edge Cases

- A negotiation with no quote: it cannot start; the buyer must record a quote first.
- Multiple quotes from the same supplier on one requirement: the latest quote anchors the opening.
- A buyer counteroffer equal to the walk-away price is allowed; one paise above is rejected.
- A zero or negative price, freight, or quantity is rejected at the boundary.
- GST treatment stays explicit per offer; an inclusive quote and an exclusive quote are compared on
  landed cost, not headline price.
- Changing the requirement's target or maximum after a negotiation starts does not rewrite history;
  it applies to the next strategy computation and is shown as a policy change.
- Approving an already approved negotiation is refused; the agreement is immutable.
- A supplier with no completed history is shown as "insufficient evidence", never as a poor
  negotiator.
- Negotiation totals above ₹1 crore still render exactly (integer paise).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST let a buyer start a negotiation from a recorded quote for a requirement.
- **FR-002**: System MUST compute a strategy for a negotiation containing target unit price,
  walk-away unit price, opening offer, and the evidence behind each value.
- **FR-003**: Target price MUST come from the buyer's target when set, otherwise from the product
  benchmark when at least three observations exist, otherwise be marked insufficient evidence.
- **FR-004**: Walk-away price MUST come from the buyer's maximum unit price when set; when unset,
  the strategy MUST say no hard cap exists and rely on the approval policy.
- **FR-005**: Opening offer MUST be deterministic, at or below the target and source quote, and
  MUST show the rule and historical concession used.
- **FR-006**: System MUST derive supplier negotiation patterns from completed negotiations:
  observed concession, typical round count, and term flexibility, each with sample size.
- **FR-007**: System MUST show "insufficient evidence" when a supplier pattern has too few
  completed negotiations; it MUST NOT display a score or probability.
- **FR-008**: System MUST record every offer and counteroffer with actor, kind, timestamp, unit
  price, GST rate and treatment, freight, packaging, other charges, payment terms, credit days,
  delivery days, MOQ, quality terms, message, rationale, and computed landed unit and total.
- **FR-009**: System MUST compute landed cost for every offer using the same integer-paise rules as
  quotes, and store the computed paise totals used for display and policy checks.
- **FR-010**: System MUST reject a buyer counteroffer whose landed unit price exceeds the
  walk-away price when a walk-away exists. Supplier asks above the walk-away are recorded for the
  trail, and the approval policy blocks them unless an owner records an override reason.
- **FR-011**: System MUST record a final agreement only after explicit buyer approval, storing the
  approver, time, and the approved offer.
- **FR-012**: System MUST require an owner to approve when the approved landed total is at or above
  the organization's approval threshold; otherwise an owner or buyer may approve.
- **FR-013**: System MUST make an approved agreement immutable; corrections require a new
  negotiation or an explicit superseding record.
- **FR-014**: System MUST rank alternative commercial term combinations by landed unit cost and
  show the delta versus the current offer.
- **FR-015**: System MUST generate simulator scenarios only from recorded supplier history, show
  the supporting sample size and date range, and suppress probabilities below the evidence
  threshold.
- **FR-016**: System MUST visually distinguish observed offers from simulated scenarios and from
  estimates.
- **FR-017**: System MUST scope every negotiation read and write to the organization and enforce
  owner/buyer write access with viewer read-only access.
- **FR-018**: System MUST write an audit entry for every negotiation creation, offer, policy
  rejection, approval, and abandonment, inside the same transaction as the mutation.
- **FR-019**: System MUST show negotiation status (active, pending approval, agreed, walked away,
  rejected) and the next allowed actions without exposing actions that are not permitted.
- **FR-020**: System MUST link the approved agreement back to the requirement, supplier, source
  quote, and every offer so the full trail can be retrieved.

### Key Entities

- **Negotiation**: one supplier conversation for one requirement, anchored to a source quote, with
  status, snapshotted bounds, current offer, approver, and timestamps.
- **Negotiation Round**: one recorded offer, counteroffer, or note with actor, kind, terms,
  computed landed cost, and time.
- **Negotiation Strategy**: the computed target, walk-away, opening offer, and evidence. Derived,
  not a source of truth.
- **Supplier Negotiation Pattern**: observed concession, round count, and term flexibility derived
  from completed negotiations, with sample size and date range.
- **Policy Decision**: the deterministic pass/fail result for an offer or approval, with the rule
  and limit that produced it.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of approved agreements can be traced to a requirement, supplier, source quote,
  every recorded offer, the approver, and the policy check that allowed them.
- **SC-002**: No offer above a configured walk-away price is ever accepted (covered by tests).
- **SC-003**: 100% of displayed offer landed costs recompute exactly from stored integer paise.
- **SC-004**: No supplier score or scenario probability is shown with fewer than three supporting
  completed negotiations.
- **SC-005**: A buyer can start a negotiation and see a strategy in under 30 seconds from a quote.
- **SC-006**: Cross-organization negotiation access returns no data (covered by integration test).
- **SC-007**: Every successful negotiation mutation produces exactly one audit entry.
- **SC-008**: A viewer is denied every negotiation mutation (covered by integration test).

## Assumptions

- Phase 2 negotiation is deterministic and rule-based. No LLM generates prices, terms, or
  probabilities; a later phase may draft message text behind the same deterministic limits.
- Negotiations are recorded manually. Messages are not sent automatically in this phase.
- The buyer's target and maximum unit prices are the primary policy inputs; the organization
  approval threshold gates high-value final agreements.
- The source quote is the latest quote from that supplier for the requirement at the time the
  negotiation starts.
- Simulated scenarios are advisory and never become offers without an explicit buyer action.
- Phase 1 quote, benchmark, supplier, requirement, and audit records are the evidence base.

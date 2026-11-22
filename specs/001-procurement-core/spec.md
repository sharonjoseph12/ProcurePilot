# Feature Specification: Procurement Core

**Feature Branch**: `001-procurement-core`

**Created**: 2026-11-22

**Status**: Implemented (Phase 1)

**Input**: PRD §6.1–6.4, §6.8, §6.12, §11, §13; Phase 0 and Phase 1 of `docs/ROADMAP.md`

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Turn a sentence into a comparable requirement (Priority: P1)

A buyer types or speaks a purchase need in plain language, reviews the extracted fields, corrects
anything wrong, and saves a structured requirement.

**Why this priority**: Every downstream capability depends on a trustworthy structured requirement.

**Independent Test**: Create an organization, paste "I need 2,000 cotton T-shirts, 180 GSM, round
neck, delivery within 15 days, target ₹280 per piece", confirm the fields, and see the saved
requirement with quantity, target, deadline, and specifications.

**Acceptance Scenarios**:

1. **Given** a signed-in buyer, **When** they paste a requirement with quantity, target price, and
   delivery window, **Then** all three are extracted and editable before saving.
2. **Given** an extracted field is wrong, **When** the buyer edits it, **Then** the saved record uses
   the corrected value.
3. **Given** missing quantity, **When** the buyer saves, **Then** validation explains what is required.

---

### User Story 2 - Compare supplier quotes on landed cost (Priority: P1)

A buyer records quotes from several suppliers, including tax and freight, and sees a ranked
comparison with the effective landed unit cost and the terms behind it.

**Why this priority**: Quotation normalization is the core promise of the product.

**Independent Test**: Add two quotes to one requirement — ₹4,900 + ₹300 freight, and ₹5,100
including freight — and verify the first is ranked by its true landed total.

**Acceptance Scenarios**:

1. **Given** a requirement, **When** a quote is added with GST and freight, **Then** landed total and
   landed unit cost are calculated and displayed with the tax explicitly broken out.
2. **Given** a pasted supplier message, **When** the buyer extracts it, **Then** price, freight, GST,
   delivery, and payment terms are pre-filled for confirmation.
3. **Given** two quotes, **When** the comparison renders, **Then** the cheaper landed unit cost is
   ranked first and every quote shows its own assumptions.

---

### User Story 3 - Know whether a price is competitive (Priority: P2)

A buyer sees a historical price range for the same product from their own past quotes, with sample
size, date span, and confidence, and each quote is flagged above, within, or below that range.

**Why this priority**: Price context is what turns a spreadsheet into intelligence.

**Independent Test**: Add quotes for the same product across two requirements and confirm the
benchmark appears with the correct median, range, and evidence list.

**Acceptance Scenarios**:

1. **Given** fewer than three observations, **When** the benchmark renders, **Then** it is labelled
   insufficient evidence and no false confidence is shown.
2. **Given** at least three observations, **When** a quote is above the range, **Then** it is flagged
   and the supporting observations are visible.
3. **Given** the benchmark, **Then** it states that it is derived from the buyer's own records, not
   live market data.

---

### User Story 4 - Record sourcing outreach and supplier evidence (Priority: P2)

A buyer drafts a requirement-specific message for a supplier, records the channel, and tracks whether
the supplier responded. The supplier profile shows only observed facts and clearly marks unmeasured
delivery and quality.

**Why this priority**: Outreach tracking creates the response evidence used later by negotiation.

**Independent Test**: Draft a message to a supplier, mark it sent and responded, then confirm the
supplier's response rate updates.

**Acceptance Scenarios**:

1. **Given** a requirement and supplier, **When** the buyer drafts outreach, **Then** a specific
   message with quantity, specifications, and deadline is stored as a draft.
2. **Given** a draft, **When** it is marked sent and later responded, **Then** both timestamps and the
   supplier response rate reflect it.
3. **Given** no completed purchases, **When** the supplier profile renders, **Then** delivery and
   quality are shown as not yet measured.

---

### User Story 5 - Secure, isolated workspace (Priority: P1)

An owner registers a business, signs in, and can only see that business's data. Buyers can record
work; viewers can read. Sensitive actions are audited.

**Why this priority**: Multi-tenant procurement data is commercially sensitive.

**Independent Test**: Create two organizations, add a supplier to each, and verify neither can see the
other's supplier or requirement.

**Acceptance Scenarios**:

1. **Given** a new visitor, **When** they register, **Then** an organization and owner are created and
   they land on an empty dashboard.
2. **Given** a viewer, **When** they attempt a mutation, **Then** it is rejected.
3. **Given** a successful mutation, **Then** an audit entry records actor, action, entity, and time.

### Edge Cases

- Duplicate email registration is rejected without revealing whether the account exists on login.
- Expired or tampered session cookies are treated as signed out.
- A quote with zero quantity, negative charge, or GST outside 0–28% is rejected.
- Transport and packaging are totals, not per-unit amounts; the UI labels them as totals.
- Deleting is not offered in Phase 1; requirements can be cancelled and quotes remain as evidence.
- Product matching for benchmarks uses a normalized product key; the buyer can edit the product name
  before saving, which changes the key.
- Amounts above ₹1 crore still render correctly (integer paise, no float drift).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Users MUST register with business name, name, email, and a password of at least 10 characters.
- **FR-002**: Users MUST sign in, sign out, and retain a session for 30 days.
- **FR-003**: System MUST scope every read and write to the user's organization.
- **FR-004**: System MUST enforce owner/buyer write access and viewer read-only access.
- **FR-005**: System MUST log authentication events and all procurement mutations to an audit trail.
- **FR-006**: System MUST create, list, view, edit, and cancel purchase requirements.
- **FR-007**: System MUST extract quantity, unit, product, target unit price, delivery date/window,
  specifications, quality notes, and location from natural-language text.
- **FR-008**: System MUST present extracted values for confirmation before saving.
- **FR-009**: System MUST support voice dictation where the browser exposes the Web Speech API.
- **FR-010**: System MUST store suppliers with contact, location, categories, GSTIN, verification, and notes.
- **FR-011**: System MUST generate a requirement-specific outreach message per supplier.
- **FR-012**: System MUST track outreach channel and status (drafted, sent, responded, no response).
- **FR-013**: System MUST accept quotes as structured entry or pasted supplier text.
- **FR-014**: System MUST extract unit price, GST rate, freight, packaging, other charges, delivery days,
  payment terms, MOQ, validity, and specifications from pasted text.
- **FR-015**: System MUST compute landed total and landed unit cost in integer paise, with GST shown
  separately and the inclusive/exclusive treatment explicit.
- **FR-016**: System MUST rank quotes by landed unit cost for a requirement.
- **FR-017**: System MUST compute a historical benchmark per normalized product from the organization's
  own quotes: count, minimum, median, maximum, interquartile range, and confidence.
- **FR-018**: System MUST label benchmarks with fewer than three observations as insufficient evidence.
- **FR-019**: System MUST flag quotes above, within, or below the benchmark range.
- **FR-020**: System MUST show supplier quote count, average landed unit cost, and outreach response rate.
- **FR-021**: System MUST show delivery and quality metrics as "not yet measured" until verified
  purchase outcomes exist.
- **FR-022**: System MUST let the organization set name, industry, location, GSTIN, and approval threshold.
- **FR-023**: System MUST reject invalid monetary and quantity input at the server boundary.
- **FR-024**: System MUST display currency as INR and dates in Asia/Kolkata.
- **FR-025**: System MUST provide a dashboard of active requirements, quotes, suppliers, drafts,
  benchmark alerts, and recent audit activity.

### Key Entities

- **Organization**: the buyer business, its profile, and approval threshold.
- **User**: a person in an organization with role owner, buyer, or viewer.
- **Session**: an opaque authenticated session.
- **Supplier**: a vendor with contact details, categories, and verification state.
- **Requirement**: a purchase need with product, specs, quantity, target price, deadline, and status.
- **Outreach**: a drafted/sent message to a supplier about a requirement.
- **Quote**: a supplier's offer with raw text, normalized charges, terms, and computed landed cost.
- **AuditEntry**: an immutable record of who changed what and when.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A first-time buyer can go from registration to a saved requirement in under 3 minutes.
- **SC-002**: A requirement with quantity, target price, and a "within N days" deadline is extracted
  correctly in at least 9 of 10 representative inputs (covered by parser tests).
- **SC-003**: A quote comparison for 5 suppliers renders in under 1 second on a local deployment.
- **SC-004**: 100% of displayed quote totals recompute exactly from stored paise values.
- **SC-005**: Benchmarks always disclose sample count and confidence; zero benchmarks with fewer than
  3 samples claim confidence.
- **SC-006**: Cross-organization access attempts return no data (covered by integration test).
- **SC-007**: Every successful mutation produces exactly one audit entry.

## Assumptions

- Phase 1 uses one buyer organization per account; invitations and multiple users arrive in Phase 5.
- Quote and requirement extraction is deterministic in Phase 1; LLM extraction arrives in Phase 4.
- PDF/image OCR, email/WhatsApp sending, POs, deliveries, invoices, and negotiation are out of scope
  for this phase and are not shown as working features.
- The deployment target is a single Node.js instance with a persistent disk; PostgreSQL migration is
  Phase 5.
- Users have a modern browser; voice input degrades silently to typing.

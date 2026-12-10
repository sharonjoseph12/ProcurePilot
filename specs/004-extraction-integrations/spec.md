# Feature Specification: Extraction and Integrations

**Feature Branch**: `004-extraction-integrations`

**Created**: 2026-12-05

**Status**: Draft

**Input**: PRD §6.2–6.3, §8.2, §12, §14, §18; Phase 4 of `docs/ROADMAP.md`

## User Scenarios & Testing *(mandatory)*

### User Story 1 - PDF and image quotation/invoice extraction with human confirmation (Priority: P1)

A buyer uploads a supplier PDF or image quotation on a requirement (or an invoice PDF/image on a purchase order), reviews the extraction status and extracted fields, corrects anything needed, and confirms saving the structured quote or invoice.

**Why this priority**: MSMEs receive supplier quotations and invoices as PDFs and images; staging extracted values for human review removes manual retyping while preserving accuracy (PRD §6.3, §18).

**Independent Test**: Upload a text-bearing PDF quotation on a requirement, verify the document record is saved with processing status and pre-filled commercial fields in the quote composer, edit/confirm, and save the structured quote linked to the document. Upload a scanned image without an external LLM key and verify the system honestly requests manual review without inventing values.

**Acceptance Scenarios**:

1. **Given** a signed-in buyer uploading a PDF quotation containing unit price, GST, freight, and payment terms, **When** extraction runs, **Then** the uploaded document is persisted with status `extracted`, extracted text, and pre-filled fields for human confirmation before creating a quote.
2. **Given** an uploaded invoice PDF on a purchase order, **When** extraction runs, **Then** invoice number, date, quantity, unit price, tax, and extras pre-fill the invoice form for buyer confirmation.
3. **Given** an image or scanned PDF when no multimodal extraction API key is configured, **When** extraction runs, **Then** status is recorded as `needs_review` with a clear disclosure rather than fabricating numbers.

---

### User Story 2 - Optional LLM provider behind deterministic validation (Priority: P2)

When an optional LLM provider key is configured, extraction and outreach/counteroffer message drafting can use the LLM, while financial totals, policy checks, and secret-leak guards remain strictly deterministic and fallback cleanly to rule-based logic when no key is configured or the provider fails.

**Why this priority**: PRD §8.2 and Constitution II allow an LLM to interpret unstructured text and draft messages while forbidding it from computing totals or bypassing buyer guardrails.

**Independent Test**: Run extraction and message drafting with no API key configured (verifying deterministic behavior and honest status), then verify with mocked/injected provider responses that invalid monetary outputs or leaked walk-away prices are caught by deterministic validation and fallback cleanly.

**Acceptance Scenarios**:

1. **Given** no LLM API key is configured, **When** a buyer extracts text or drafts a message, **Then** deterministic parsers and templates complete the action and the workspace accurately reports deterministic mode.
2. **Given** an LLM response containing commercial fields, **When** processed by the system, **Then** every monetary/rate field passes strict deterministic validation and `computeLandedCost` / `computeInvoiceTotal` recomputes totals in integer paise.
3. **Given** an LLM-drafted counteroffer message that inadvertently mentions the buyer's walk-away limit, **When** guardrails run, **Then** the unsafe draft is rejected and the deterministic walk-away-safe template is returned.

---

### User Story 3 - Email and WhatsApp adapters with idempotent inbound handling (Priority: P1)

An organization configures its inbound webhook token and optional outbound channel credentials, sends outreach/counteroffer messages when configured (with recoverable failure logging), and receives inbound supplier WhatsApp or email messages idempotently into a reviewable Inbox.

**Why this priority**: Eliminates lost WhatsApp/email replies and ensures duplicate webhook deliveries or repeated supplier messages never create duplicate records (PRD §12).

**Independent Test**: Deliver an inbound supplier quote message via the webhook endpoint for an organization, confirm the supplier is matched, outreach status updates to `responded`, and a staged draft appears in Inbox; deliver the exact same external message ID a second time and verify idempotent no-op handling (`duplicate: true`).

**Acceptance Scenarios**:

1. **Given** a valid inbound WhatsApp or email webhook payload with an organization token/mapping and `externalMessageId`, **When** received the first time, **Then** it persists an `inbound_messages` record, matches any org supplier by phone/email, marks sent outreach `responded`, parses draft quote terms, and creates an inbox notification.
2. **Given** an already-processed `(org_id, channel, externalMessageId)`, **When** the webhook is delivered again, **Then** the endpoint returns success with `duplicate: true` and creates zero duplicate messages, quotes, or notifications.
3. **Given** outbound channel credentials are not configured, **When** viewing outreach or counteroffer controls, **Then** manual copy-paste remains available and live send buttons honestly show channel configuration status without pretending to send.
4. **Given** an outbound send attempt fails at the provider, **When** recorded, **Then** the failure is logged with retry capability so communication attempts are recoverable.

---

### User Story 4 - Notifications for delays, discrepancies, and approvals (Priority: P1)

Buyers and owners receive persisted in-app notifications whenever an agreement or PO requires owner approval, a delivery slips or reports a delay, a four-way reconciliation opens a discrepancy, or a new inbound supplier message arrives.

**Why this priority**: Prevents silent bottlenecks on high-value approvals, missed supplier delays, and unaddressed invoice mismatches.

**Independent Test**: Trigger an agreement pending owner approval, a delayed delivery, and a reconciliation discrepancy; open `/app/inbox` and verify all three notifications appear with links to the exact entity, then mark them read.

**Acceptance Scenarios**:

1. **Given** a negotiation or PO enters `pending_approval` / `awaiting_approval`, **When** saved, **Then** an `approval_needed` notification is written inside the transaction.
2. **Given** a delivery delay or open four-way discrepancy occurs, **When** saved, **Then** a `delay` or `discrepancy` notification links directly to the affected purchase order.
3. **Given** a user clicks mark read or mark all read in `/app/inbox`, **When** saved, **Then** unread badge counts update and the read timestamp persists.

### Edge Cases

- Uploading an oversized (> 8 MB) or unsupported file type is rejected with a clear validation error.
- Inbound webhooks with missing or mismatched organization tokens or invalid HMAC signatures return `401 Unauthorized` without revealing tenant details.
- Inbound webhook payloads without a matching supplier still land safely in `/app/inbox` as an unmatched supplier message so no response is dropped.
- Confirming a staged quote or invoice from `/app/inbox` routes into the normal server validation, `computeLandedCost` / duplicate-invoice check, and audit log.
- Viewers can read `/app/inbox` notifications and messages, but cannot mark read, confirm drafts, send channel messages, or rotate webhook tokens.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST store uploaded PDF/image quotation and invoice documents scoped by `org_id` with checksum, file metadata, processing status (`extracted`, `needs_review`, `confirmed`, `dismissed`), extraction provider, and extracted structured fields.
- **FR-002**: System MUST extract text from uncompressed and `FlateDecode` PDF files without requiring external runtime services, and stage parsed quotation or invoice fields for explicit human confirmation before saving a Quote or Invoice.
- **FR-003**: System MUST support an optional configured LLM provider (Gemini or OpenAI) for multimodal document extraction and message drafting, strictly enforcing deterministic Zod/paise validation and walk-away secret checks, and degrading cleanly to deterministic mode when unconfigured.
- **FR-004**: System MUST provide an authenticated inbound webhook endpoint handling WhatsApp Business Cloud verification/events and normalized email inbound payloads with `(org_id, channel, external_message_id)` idempotency.
- **FR-005**: System MUST support outbound Email/WhatsApp adapter dispatch when configured, logging `outbound_messages` with `sent`/`failed` state and retry support, while never pretending to send when unconfigured.
- **FR-006**: System MUST automatically match inbound sender phone/email against organization suppliers, update matching `sent` outreach threads to `responded`, and stage extracted quote proposals in `/app/inbox`.
- **FR-007**: System MUST create persisted `notifications` inside transactions for owner approvals (`approval_needed`), PO delivery delays (`delay`), open four-way discrepancies (`discrepancy`), and inbound supplier messages (`inbound_message`), with read tracking.
- **FR-008**: System MUST provide an organization integrations panel in `/app/settings` showing live provider status and allowing `owner` users to generate/rotate inbound webhook tokens and configure WhatsApp phone number mapping.

### Key Entities

- **DocumentUpload**: Stored quotation/invoice file with processing state, extraction method, extracted text, draft JSON, and confirmed target link.
- **InboundMessage**: Idempotent supplier reply from WhatsApp/email keyed by `(org_id, channel, external_message_id)`, linked supplier/document, and review status.
- **OutboundMessage**: Recorded outbound WhatsApp/email dispatch attempt with delivery status, external ID, and recoverable error details.
- **Notification**: Actionable org-scoped alert for approvals, delays, discrepancies, and inbound messages with `read_at`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Uploading a text PDF quotation extracts commercial fields into confirmation inputs in under 2 seconds locally without external API calls.
- **SC-002**: 100% of duplicate inbound webhook deliveries with identical `(org_id, channel, external_message_id)` return idempotently without duplicate rows or notifications.
- **SC-003**: 100% of approval-pending, delay, and discrepancy events produce actionable in-app notifications inside the same transaction.
- **SC-004**: Unconfigured LLM/channel integrations degrade cleanly with honest status disclosure and zero fabricated extraction results.

## Assumptions

- Local disk storage under `./data/uploads` (or `UPLOAD_DIR`) holds uploaded attachments in single-node deployment; object storage (Supabase/S3) arrives in Phase 5.
- Real outbound WhatsApp/Email HTTP calls require valid environment credentials (`WHATSAPP_ACCESS_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID`, `RESEND_API_KEY` / `EMAIL_FROM`).

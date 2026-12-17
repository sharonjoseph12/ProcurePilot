# ProcurePilot Roadmap

Phases are vertical slices. Each phase ends with working software, passing checks, and an updated
`docs/PROGRESS.md`. A phase may not begin until the previous phase's exit criteria are met.

## Phase 0 — Foundation
**Status:** done (with Phase 1)
- Spec Kit constitution, spec, plan, tasks, and handoff protocol.
- Next.js app, two-color design system, SQLite schema and migrations.
- Organization onboarding, email/password auth, sessions, roles, audit log.
- Buyer settings and approval threshold.

**Exit:** a new user can register an organization, sign in, and reach an empty dashboard.

## Phase 1 — Core Procurement Loop
**Status:** done
- Suppliers: directory, contacts, categories, verification state, notes.
- Requirements: natural-language intake, deterministic extraction, confirmation, editing, status.
- Outreach: generated supplier messages, channel tracking, response status.
- Quotes: paste-and-parse or structured entry, normalization, landed cost, GST explicit.
- Price intelligence: historical benchmark with sample size, range, confidence, evidence.
- Supplier view: observed quote and response metrics; verified delivery/quality marked unavailable.
- Dashboard and audit trail.

**Exit:** a buyer can go from a sentence to a ranked, evidence-backed quote comparison and record
outreach, with every figure recomputed from stored data.

## Phase 2 — Negotiation Intelligence
**Status:** done
- Supplier-specific strategy from historical quotes, concessions, and terms.
- Target price, walk-away price, opening offer, counteroffer generation.
- Negotiation simulator with evidence-gated scenarios.
- Multi-variable trade-offs (price, freight, payment terms, delivery, MOQ).
- Offer/counteroffer ledger, buyer approval, policy enforcement.

**Exit:** every negotiated agreement is traceable to an approved policy and an evidence trail.

## Phase 3 — Purchase Lifecycle and Memory
**Status:** done
- Purchase orders with status workflow and approval.
- Deliveries, partial receipts, inspections, invoices.
- Four-way reconciliation and discrepancy reports.
- Verified supplier delivery, quality, defect, and responsiveness metrics.
- Procurement memory that feeds benchmarks and recommendations.

**Exit:** completed transactions update supplier metrics used by the next requirement.

## Phase 4 — Extraction and Integrations
**Status:** done
- PDF and image quotation/invoice extraction with human confirmation.
- Optional LLM provider for extraction and message drafting, always behind deterministic validation.
- Email and WhatsApp Business Cloud adapters with idempotent inbound handling.
- Notifications for delays, discrepancies, and approvals.

**Exit:** inbound supplier documents and messages become reviewed structured records without manual retyping.

## Phase 5 — Hardening and Scale
**Status:** done
- PostgreSQL migration, connection pooling, backups, and restore drills.
- Multi-user invitations, fine-grained RBAC, SSO readiness.
- Observability, error tracking, rate limits, and security headers.
- End-to-end tests, load tests, and deployment runbook.

**Exit:** production deployment with monitored SLOs and a tested recovery path.

## Post-MVP PRD completion

- **Done** Workspace supplier search and evidence-backed sourcing before quote outreach (PRD §6.2, spec `008`).
- **Done** Record buyer-initiated follow-up attempts on unanswered outreach threads (PRD §6.2, spec `009`).
- **Done** Link expected deliveries, delays and open discrepancies to filtered orders with outstanding quantities (spec `011`).
- **Done** Improve the two-color workspace and surface dated supplier delivery evidence, expected deliveries and linked supplier delay notices (PRD §6.10 and §11, spec `010`).
- **Pending provider selection** Public supplier discovery through an approved sourcing integration (PRD §6.2).

## Explicitly Out of Scope (all phases unless re-approved)
Autonomous payments, fully autonomous purchasing, ERP replacement, supplier marketplace, and
predictive models without representative data. See PRD §14.

## Spec 012 · Channel workspace

Shared section navigation, signed WaCRM and Resend intake and buyer-controlled replies passed local verification. Exit requires live receipt, duplicate handling and approved delivery checks under T005 in `specs/012-channel-workspace/tasks.md`.

## Spec 013 · Local negotiation drafting

Competition requirement independent of hosted provider verification. Exit requires real loopback inference, protected terms, explicit fallback, project checks and restart instructions.

## Spec 014 · Competition tools

See `specs/014-competition-tools/tasks.md` for offline voice, supplier memory, scenario replay, verified savings and privacy.

## Spec 015 · Workspace insights

Reviewable imports, local English OCR and visual procurement comparisons. See `specs/015-workspace-insights/tasks.md`.

## Post-roadmap 016 · Offer review

Exit when excluded prices cannot win or be approved, comparisons explain total cost and recovery, and checks pass. See `specs/016-offer-review/`.

## Post-roadmap 017 · Supplier conversations

Exit when the buyer can prepare individual drafts in batches, review supplier threads and act on replies without ambiguous matches or automatic dispatch. See `specs/017-supplier-conversations/`.

## Post-roadmap 018 · Agreement review

Exit when stale direct and negotiated agreements cannot write, owners can review overrides, and verification passes. See `specs/018-agreement-review/`.

## Post-roadmap 019 · Buyer outcomes

Exit when open billing checks are ranked, owner results are traceable and a buyer can prepare a clarification from recorded evidence. See `specs/019-buyer-outcomes/`.

## 020 · Negotiation focus

Exit when active negotiations distinguish proposals from offers, explain the next action, and reject stale rounds.

## 021 · Buying queue

Exit when buyers can prioritize active negotiations using supplier-backed totals and see deadlines and original pending replies.

## 022 · Reply revisions

Exit when one reviewed reply records one traceable supplier offer without approval or duplicate conversion.

## 023 · Gmail access

Exit with authenticated consent, private message selection and audited one-time import. Live access requires user consent.

## 024 · AI Mail Agent

Exit when buyers can inspect selected mail and compare matched supplier quotes privately with terms and next steps.

## 025 · Offer follow-up

Exit with comparable advance estimates, risk-specific supplier drafts and no automatic sending.

## 026 · Local Ollama

Verify local drafting, rehearsal and document fallback with installed Qwen models and no cloud inference.

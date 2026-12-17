# Progress

Last updated: 2026-12-17

## Spec 026 · Local Ollama

Enabled LOCAL_AI on this Mac. Replaced the dedicated llama.cpp and hosted inference paths with local Ollama. Qwen 2.5 7B handles questions and rehearsal. Qwen 3.5 4B assists document fallback before invoice defaults. All seven live prompts, typecheck, 156 tests, lint, diff check and Webpack production build passed. Turbopack still fails binding a CSS worker port. Visible Chromium verified model status, mail follow-up, negotiation, rehearsal, image extraction and both confirmed document types. A second invoice test captured ₹42 against an order rate of ₹40. Eight screenshots in `~/Downloads/ProcurePilot-Showcase/Ollama-QA/`.

## Local browser showcase QA

Visible Chromium on an isolated Webpack production server and temporary SQLite database. Report and 62 screenshots in `~/Downloads/ProcurePilot-Showcase/Browser-QA/index.html`. Registration, owner/buyer/viewer roles, sourcing, drafts, quote ranking, approval, ordering, partial receipts, inspection, invoice variance and duplicate rejection, closure, delays, OCR, voice, imports, exports and audit views exercised. Typecheck, 153 tests, lint and Webpack build passed. Default Turbopack build failed binding a worker port. No provider delivery or live mailbox import.

Follow up on the local model endpoint mismatch (Ollama 11434 versus 18089), the voice flag, partial-delivery status after full receipt, internal details on the printed PO and retained document when switching quote input. No application code changed.

## Local integration tooling

After test-user setup, the live localhost Gmail flow returned `gmail=connected` following Google's read-only grant and profile check. Three focused tests passed. No live message search, preview or import performed in this check. The connection is session-bound.

Local showcase only. Generated synthetic inputs outside the repository in `~/Downloads/ProcurePilot-Showcase` and verified comparison, quotation, invoice and voice parsing without writing workspace data. Google denied the live consent attempt in Testing. Check the selected account against Audience → Test users before retrying. No Resend or deployment needed.

Enabled and verified Gmail API in the active ProcurePilot Google Cloud project. Local login returned 200 and signed-out Gmail routes redirected. Verified the downloaded web OAuth client's project and callback, moved the JSON outside the repository and loaded credentials from ignored `.env.local`. Typecheck, 153 tests and lint passed. Live browser consent, private preview and authorized import remain pending. Local redirect URI is `http://localhost:3000/api/auth/gmail/callback`.

Configured Codex's global chrome-devtools and google-cloud-cli MCP servers outside the app. Verified isolated Chromium page listing and a read-only service query using the signed-in gcloud CLI. Gmail API was absent from the active project's enabled services. ProcurePilot OAuth setup remains separate.

## Local model setup · Apple M5

Installed FFmpeg, CMake and Poppler via Homebrew. `pnpm voice:setup` verified Whisper Small at `.local-ai/whisper.bin` and built whisper-cli. `src/lib/voice.ts` transcribed the bundled English WAV and `scripts/read-image.mjs` read a PDF reference correctly. Existing Ollama models passed direct checks for vision (qwen3.5:4b), text (qwen2.5:7b) and embeddings (nomic-embed-text:latest, 768 dimensions). App routing is unchanged. Ollama integration remains pending.

## Spec 025 · Offer follow-up

Added explicit advance estimates and private follow-up templates. Added chart controls and editable per-offer drafts with optional local AI suggestions. Merged comparison bars with supplier details in Inbox. Kept source messages and follow-ups expandable. Simplified Overview counts and kept invoice checks and supplier charts visible above expandable records. Typecheck, 153 tests, lint, git diff --check and pnpm build --webpack passed. Default pnpm build remains blocked by a Turbopack CSS worker port restriction. Inspected static mail comparison at 360px and 1080px. Signed-in Overview and Gmail interaction checks remain open.

## Spec 024 · AI Mail Agent

Added structured offer extraction and quantity, tax, charge and subtotal checks. Added Inbox AI Mail Agent, Gmail preview, local paste review, source comparison, risk notes and optional on-device questions. Typecheck, 151 tests in 23 files, lint, build and all seven local AI checks passed. Verified the selected PP-001 body in static phone and desktop renders. Four blocks, two matching offers, ₹200 difference before GST. The live authenticated Gmail selection still requires the buyer’s browser session.

## Spec 023 · Gmail access

Added Google read-only authorization and callback routes, session binding, PKCE and encrypted temporary access. Added private search, explicit plain-text import and local disconnect. Typecheck, 148 tests in 22 files, lint and production build passed. Login returned 200 and signed-out settings and callback requests redirected correctly. OAuth and message imports used isolated responses. Live Google consent and the Gmail profile check succeeded at 18:27 UTC on 2026-12-16. No live message import verified.

## Spec 022 · Reply revisions

Final checks passed. Typecheck, 147 tests across 22 files, lint, production build and git diff --check. Verified the local foreign key and unique source index, plus desktop and mobile review layouts.

Added migration 0009, transactional source validation, audit links and pending-only quote conversion and dismissal. Connected inbox review, conservative draft extraction and both source links. First run passed 146 tests. Added billing unit checks after phone review and coverage for duplicate quote conversion. Updated PostgreSQL export schema and insertion order for source links.

## Spec 021 · Buying queue

Verification passed. Typecheck, 144 tests in 21 files, lint, production build and git diff --check. Rendered all four views and inspected desktop and mobile. See docs/HANDOFF.md for follow-up.

Added scoped supplier revision and reply lookup and ranked buying decisions. Added negotiation views and detail delivery guidance. Added calendar order deadlines and approval warnings. Fixed shared database test cleanup after the first run.

## Spec 020 · Negotiation focus

Final verification passed. Typecheck, 141 tests in 21 files, lint, production build and git diff --check. Login returned 200. See docs/HANDOFF.md for remaining browser and provider checks.

Added supplier offer selection, target comparison and stale-round checks. Integrated the active workbench, separate drafts, next actions and message review. First checks passed (140 tests). Desktop and phone inspection exposed a rounding overshoot. Adjusted target arithmetic and added coverage for GST, charges and waived fees. Separated historical estimates (nearest price) from budget ceilings after a replay regression.

## Spec 019 · Buyer outcomes

Defined the first buyer segment, value proposition, pricing hypothesis and four-week validation plan in `docs/BUYER_STRATEGY.md`. Implemented traceable owner outcomes, billing checks and supplier clarification drafts. Reviewed Overview at 360px and 1080px. Stale invoice reviews rejected in integration tests. Typecheck, 138 tests across 21 files, lint, production build and whitespace checks passed. Local login HTTP 200. Supplier contacts and actual payments were not tested.

## Spec 018 · Agreement review

Server-side review versions and immediate SQLite approval transactions now cover direct and negotiated approvals. The first regression run caught a CSV test preparing an order without a review version. Updated its agreement setup. Added product, unit and quantity protection after the first quote and recomputation before approval. Reviewed the real sheet component with an existing original quote and a pending owner decision in isolated Chromium previews at 360px and 1080px. Mobile buttons fit in both examples. Typecheck, 135 tests across 20 files, lint, production build and seven local AI prompts passed. Login returned 200 on port 3000. Approval mutations were tested in isolated SQLite only. No live communications.

## Spec 017 · Supplier conversations

Provider setup follow-up. Bound direct Meta and Resend credentials to the configured workspace, added missing-setting hints and stopped offering a relative webhook URL on localhost. Checked the Meta subscription handler in process with the new private local verification token and an invalid token. Correct challenge returned with 200 and rejection returned 403. No provider accounts or public endpoint are available. No live traffic tested. Typecheck, 135 tests, lint and production build passed. Local login returned HTTP 200.

Added batch RFQ drafts, saved-message handoffs and migration 0008 for suggested and confirmed requirement links. Matching requires one open request for that sender and channel. Inbox conversations now display saved drafts, matched replies, landed totals by round and delivery attempts. Added local question drafting and provider setup guidance. Reviewed the rendered comparison and timeline at 360px and 1080px. A purchase lifecycle regression caught a restriction on outreach after approval. Restored follow-up and reran typecheck, all 133 tests across 20 files, lint and production build successfully. Seven local AI prompts passed. Login returned HTTP 200 after restart. Live provider delivery is unverified.

## Spec 016 · Offer review

Implemented shared offer checks for comparison and approval in `src/lib/offer-review.ts`. Whole-order totals determine price rank. See `docs/PRODUCT_RESEARCH.md` for market evidence, design trade-offs and a proposed 90-day pilot.

Replaced duplicate quote bars with a comparison of eligible totals and speed premiums. Reviewed the rendered component against an existing local workspace at 360px and 1080px. Typecheck, 130 tests across 19 files, lint and production build passed together after an earlier transient lint directory error. Local login returned HTTP 200. Live provider delivery and buyer pilot outcomes remain unverified.

## Spec 015 · Workspace insights

Price memory uses dated quote, issued order and imported observations. A daily median chart is shown for two or more Indian calendar days. Reviewed the actual rendered component with an existing development workspace at 360px and 1080px.

Quote review now requires an explicit supplier after extraction and replaces stale terms. The save action rejects missing, mismatched and previously linked quote attachments. Typecheck, 128 tests across 18 files, lint and build passed. Lint and build were rerun after an interrupted check. Seven local model prompts passed and the restarted frontend returned HTTP 200 for login.

Added a reviewed price history import and a WhatsApp text export picker. English OCR successfully read the same unit price and freight from a PNG and scanned PDF using Sharp, Poppler and Tesseract.
Verification passed for typecheck, 127 tests across 18 files, lint, production build and git diff whitespace checks. Reviewed 19 HTTP routes in isolation and four layouts with production CSS at 360px and 1280px. Parsed a first-sheet XLSX fixture and checked both OCR formats. No live supplier records were used.


## Spec 014 · Competition tools

Added supplier price memory, invoice verification gates, a local model diagnostic, supplier rehearsal and the voice workflow. Typecheck, 124 tests across 17 files, lint and production build passed. Verified local English Ogg/Opus transcription, four drafting priorities and three rehearsal prompts. Authenticated local pages showed all five features, two projected receipts and one verified receipt. The primary login returned HTTP 200. Real Hindi, Tamil and Malayalam audio and a disconnected laptop rehearsal remain unverified.

## Spec 013 · On-device negotiation

Buyer workbench and local AI safeguards implemented. Added a break-even alert when unit-price savings disappear at landed cost. See `docs/COMPETITION.md` for setup and rehearsal.
Typecheck, 116 tests in 16 files, lint and production build passed. Verified the runtime and model checksums. All four local priority prompts returned accepted questions in 1.374–4.119 s. Confirmed fallback with the model stopped and HTTP 200 with drafting controls in an isolated active negotiation. Full laptop network disconnection remains a rehearsal step.


## Spec 012 · Channel workspace

T001–T004 passed locally. Inbox, Settings and Orders share the animated navigation. Supplier review requires explicit matching for ambiguous contacts. WaCRM and Resend support signed incoming events and buyer-selected replies. See `docs/DEPLOYMENT_RUNBOOK.md` for configuration.

Typecheck, 109 tests in 15 files, lint and production build passed. Checked 18 authenticated pages in an isolated development workspace, reviewed 360px and 1280px layouts and verified HTTP 200 on the Turbopack login page. Provider requests used offline test responses. T005 needs an HTTPS deployment, accounts and approved contacts.

Spec 011 completed linked delivery and discrepancy queues for PRD §§6.10, 11.1 and 11.5. Overview and Orders share the same tenant-scoped classification in `src/lib/queries.ts`. Typecheck, 106 tests across 15 files, lint and production build passed. All three filters returned successfully with demo orders.

## Floating navigation and populated development demo

The desktop dock includes all eight destinations. Phones show five primary icons plus the full Menu. The sign-in panel uses animated contours, and `src/components/login-wave.tsx` uses 48 randomized sinusoidal offsets to reveal the dashboard. Reduced motion skips the reveal. The workspace and login use ink and paper.

Each new development demo gets an isolated fictional purchase history via `src/lib/demo-workspace.ts` in the owner registration transaction. Production rejects demo login. Normal registrations remain empty. Existing workspaces receive no sample records. Shared order reconciliation moved to `src/lib/sync-reconciliation.ts`.

Isolated HTTP checks covered 18 entry points including all order filters and 19 individual record pages. Desktop and phone renders included populated Overview, Orders and Inbox. Impeccable captured the dock highlight over 260 ms and reduced motion at 0 ms. The first dashboard frame during demo sign-in had the ink layer in place. Separate replay captured the 580 ms wave and immediate reduced-motion state. Typecheck, 107 tests, lint and production build passed.

## Workspace organization

Settings, Inbox and Orders use linked views in `src/components/ui.tsx`. New workspaces start with one purchase prompt. List pages remove duplicate actions, and `src/app/globals.css` stacks labeled record fields on phones. Requirement details group source material under a disclosure.

Verified demo sign-in against isolated SQLite and 15 HTTP requests covering all Settings and Inbox views plus the main lists. Impeccable screenshots of rendered login, fresh Overview, Settings and Inbox were reviewed at 360 and 1280 px. All 107 tests, typecheck, lint and production build passed.

## Local sign-in

`next.config.ts` allows React stack reconstruction in development only. `src/app/(auth)/login/page.tsx` offers a local demo through `src/app/actions/auth.ts`. Each click registers a separate owner with random credentials and a populated sample workspace. Rows persist in local SQLite after logout. The development login response and CSP were verified over HTTP. The local health probe passed after creating `data/uploads`.

## Where we are

**Phases 1–5, codebase audit fixes, and printable PO / safe CSV export (`006-po-print-export`): complete.**
All implementation tasks in specs `001`–`006` and `008`–`011` are checked off; spec `007` has only its external T013 rehearsal open. The handoff still lists the live PostgreSQL runtime cutover as outstanding.

## Spec 007 implementation

Production deployment and recovery code is implemented. The service checks persistent storage, Inbox offers tenant-scoped original downloads, the recovery CLI packages SQLite with referenced uploads, and operator scripts publish encrypted restic snapshots and send readiness and freshness alerts. Tasks T001–T012 are checked off. T013 still requires the hosted rehearsal, seven days of freshness evidence, and a second operator.

Local HTTPS rehearsal verified buyer sign-in and Secure cookies, requirement creation, viewer write denial, cross-tenant download denial, restart persistence, and original-file download after isolated restore. An encrypted restic repository on local test storage exercised publication, restore, and interruption before eligibility tagging. The monitor sent both readiness and stale-backup alerts to a local HTTPS receiver. Corrupt and unsafe data cases were checked in automated tests.

## Spec 008 implementation

PRD §6.2 and §14 workspace supplier sourcing is implemented in `specs/008-supplier-sourcing/`. Buyers can search supplier names, categories and locations from a requirement, see matching categories or their own prior issued orders, and draft outreach through the existing audit trail. Prior order evidence excludes other workspaces, other products and unissued or cancelled orders. Tests cover search, ordering and isolation. Firefox verified the buyer flow through a draft and confirmed the supplier was removed from the new-outreach chooser. The form fit at 360 px without horizontal overflow.

## Spec 009 implementation

Buyers and owners can record completed contact attempts on unanswered supplier outreach. Follow-up history retains channel, recorder, timestamp and optional notes. The original message, send and reply timestamps, and response status stay intact. A retry creates one follow-up and one audit row. Verified at 360 px in Firefox, with a populated SQLite database upgrade, a SQLite backup and restore, and a PostgreSQL SQL export containing the recorded follow-up.

## Spec 010 implementation

The workspace now uses an ink rail on desktop and a paper mobile navigation sheet with shadcn-style Radix primitives and Tailwind motion utilities. Landing and Overview use the existing ink and paper palette. Viewer routes and controls align with mutation permissions. Overview includes pending supplier replies, dated delivery evidence, expected deliveries, delays and reconciliation counts. Clear inbound supplier delay notices link the matching open order in Inbox and preserve the order for buyer review.

The PRD coverage review is in `specs/010-workspace-polish/coverage.md`. Firefox covered nine workspace routes at 768 px and 360 px, the desktop landing and overview, keyboard opening and dismissal, focus return, reduced motion, viewer routes and sign-out. The final mobile motion review confirmed the background stays aligned when closing. The supplier search-to-draft and follow-up flows also passed in Firefox. The production build passed when invoked directly with the approved Node runtime.

## Audit hardening pass (2026-12-10)

A focused review of the order, integration, and extraction code fixed eight concrete defects:

- The LLM ceiling guard now compares every numeric token in paise instead of formatted strings, so `145.5`, `145.500`, and grouped forms cannot leak the hidden walk-away price.
- `organizations.whatsapp_phone_id` has a partial unique index (`drizzle/0006`), owner edits reject IDs already connected to another workspace, and the inbound webhook fails closed on ambiguous matches.
- Reconciliation warnings (`delayed_delivery`, `uninspected_receipts`) no longer open a blocking discrepancy; only `severity: "discrepancy"` flags gate completion.
- PDF stream inflation is capped at 4 MB, preventing decompression bombs on uploaded documents.
- The invoice unit-price regex no longer treats `GST Rate: 18%` as an ₹18 line item.
- Requirement quantity, unit, and product are locked once a negotiation is agreed or a PO exists, and PO creation rejects closed or cancelled requirements.
- Recording a supplier's revised delivery date no longer overwrites the original promise used for on-time metrics.
- Retrying an outreach message no longer regresses a `responded` supplier or rewrites the outbound `createdAt`.

A second pass over auth, validation, negotiation, queries, and health fixed eight more:

- `parseRupeesToPaise` rejects amounts beyond safe-integer paise instead of persisting floats.
- Login lockout is keyed by email plus hashed client IP, so one client cannot lock out another.
- Impossible calendar dates (`2026-02-31`) are rejected by a round-trip check.
- `/api/health` caches the `PRAGMA quick_check` result for 30 seconds.
- `parseCreditDays("Net 30")` now returns 30.
- Inbox open requirements exclude cancelled records.
- `acceptInvitation` re-checks and conditionally updates the invitation inside the transaction.
- Negotiation update clears a stale `overrideReason` when none is supplied.

## Checks

| Command | Result |
| --- | --- |
| `pnpm typecheck` | clean |
| `pnpm test` | 15 files, 107 tests passing |
| `pnpm lint` | clean (0 errors, 0 warnings) |
| `pnpm build` | passed on 2026-12-10 with 24 app/API routes plus `/_not-found` |
| `pnpm build --webpack` | passed on 2026-12-06 with the approved Node runtime, 24 app/API routes plus `/_not-found` |
| Backup & restore drill | verified on 2026-12-05 (`pnpm db:backup`, `pnpm db:restore`, `pnpm db:pg-export`) |

The CSV assertion in `tests/csv.test.ts` expects `42.50` for 4,250 paise. The latest typecheck, tests, and lint passed. `systemd-analyze verify ops/procurepilot.service` and shell syntax checks passed.

Built routes: `/`, `/login`, `/register`, `/invite/[token]`, `/api/health`, `/api/documents/[id]`, `/api/orders/export`, `/api/webhooks/inbound`, `/app`, `/app/inbox`, `/app/requirements`, `/app/requirements/new`, `/app/requirements/[id]`, `/app/requirements/[id]/edit`, `/app/negotiations`, `/app/negotiations/[id]`, `/app/orders`, `/app/orders/[id]`, `/app/suppliers`, `/app/suppliers/new`, `/app/suppliers/[id]`, `/app/suppliers/[id]/edit`, `/app/audit`, `/app/settings`, plus `/_not-found`.

## What exists

Foundation & Domain (Phases 1–5 + Audit Hardening)
- `src/lib/db/schema.ts` & `drizzle/0000`–`0006` — 24 SQLite tables (`organizations`, `users`, `sessions`, `login_attempts`, `invitations`, `rate_limits`, `system_events`, `suppliers`, `requirements`, `quotes`, `outreach`, `outreach_follow_ups`, `negotiations`, `negotiation_rounds`, `purchase_orders`, `deliveries`, `inspections`, `invoices`, `reconciliations`, `document_uploads`, `inbound_messages`, `outbound_messages`, `notifications`, `audit_log`).
- `src/lib/db/postgres-schema.ts` & `src/lib/db/pg-export.ts` — complete `drizzle-orm/pg-core` schema parity (`PG_TABLE_ORDER`, `bigint` for integer paise & epoch ms) and topological transactional SQL exporter (`pnpm db:pg-export`).
- `src/lib/backup.ts`, `src/lib/db/backup.ts`, `src/lib/db/restore.ts` — atomic online SQLite backup (`pnpm db:backup`) and verified restore drill (`pnpm db:restore` checking `PRAGMA integrity_check`, `PRAGMA foreign_key_check`, SHA-256, and row-count parity).
- `src/lib/session.ts`, `src/lib/auth.ts`, `src/app/actions/team.ts`, `src/app/(auth)/invite/[token]/page.tsx` — hashed single-use team invitations, role controls (`owner`/`buyer`/`viewer`) with last-owner lockout guard, member disabling with immediate session deletion, `changePassword` & `revokeOtherSessions` multi-session invalidation, and workspace SSO metadata readiness.
- `src/lib/quote-write.ts` & `src/lib/queries.ts` — shared transactional quote insert + closed/cancelled requirement guard, batched dashboard delayed-PO query, unified negotiation + PO approval counters, and org-scoped queries across all modules.
- `src/lib/rate-limit.ts`, `src/lib/observability.ts`, `src/app/api/health/route.ts`, `src/app/error.tsx`, `src/app/(app)/app/error.tsx`, `next.config.ts`, `docs/DEPLOYMENT_RUNBOOK.md` — durable DB rate limiting on webhooks/invites, secret-scrubbed telemetry (`system_events`), `/api/health`, recoverable error boundaries, `8mb` Server Action upload limit, hardened CSP + CORP headers, and deployment operations guide.

Tests
- `tests/` (15 files, 107 tests) covers domain calculations, parsers, LLM guardrails, DB constraints and tenant isolation, server actions and inbound webhooks, CSV serialization and order export, approval and delay counters, team RBAC, session revocation, rate limiting, health, backup/restore, PostgreSQL export parity, and WAL concurrency.

## Next

1. Finish T013 in `specs/007-production-deployment-recovery/tasks.md` once the approved deployment host, HTTPS hostname, remote repository and operator alert destination are available.
2. PRD §6.2 public supplier discovery awaits an approved sourcing provider.

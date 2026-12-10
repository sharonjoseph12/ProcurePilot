# Progress

Last updated: 2026-12-10

## Where we are

**Phases 1–5, codebase audit fixes, and printable PO / safe CSV export (`006-po-print-export`): complete.**
All implementation tasks in specs `001`–`006` and `008`–`010` are checked off; spec `007` has only its external T013 rehearsal open. The handoff still lists the live PostgreSQL runtime cutover as outstanding.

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
| `pnpm test` | 15 files, 106 tests passing |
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
- `tests/` (15 files, 106 tests) covers domain calculations, parsers, LLM guardrails, DB constraints and tenant isolation, server actions and inbound webhooks, CSV serialization and order export, approval and delay counters, team RBAC, session revocation, rate limiting, health, backup/restore, PostgreSQL export parity, and WAL concurrency.

## Next

1. Finish T013 in `specs/007-production-deployment-recovery/tasks.md` once the approved deployment host, HTTPS hostname, remote repository and operator alert destination are available.
2. PRD §6.2 public supplier discovery awaits an approved sourcing provider.

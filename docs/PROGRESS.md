# Progress

Last updated: 2026-12-05

## Where we are

**Phase 1 (Procurement core) & Phase 2 (Negotiation intelligence): complete.** All of
`specs/001-procurement-core/tasks.md` (T001–T037) and `specs/002-negotiation/tasks.md` (T001–T022)
are implemented, unit/integration tested, visually verified in headless Firefox, and building.
Phase 3 (purchase lifecycle and memory) has not started.

## Checks (last run 2026-12-05 01:15 IST)

| Command | Result |
| --- | --- |
| `pnpm typecheck` | clean |
| `pnpm test` | 8 files, 62 tests passing |
| `pnpm lint` | clean (0 errors, 0 warnings) |
| `pnpm build` | success, 17 routes |

Built routes: `/`, `/login`, `/register`, `/app`, `/app/requirements`, `/app/requirements/new`,
`/app/requirements/[id]`, `/app/requirements/[id]/edit`, `/app/negotiations`,
`/app/negotiations/[id]`, `/app/suppliers`, `/app/suppliers/new`, `/app/suppliers/[id]`,
`/app/suppliers/[id]/edit`, `/app/audit`, `/app/settings`, plus `_not-found`.

## What exists

Foundation & Domain (Phase 1 + Phase 2)
- `src/lib/db/schema.ts` — `organizations`, `users`, `sessions`, `login_attempts`, `suppliers`,
  `requirements`, `quotes`, `outreach`, `negotiations`, `negotiation_rounds`, `audit_log`.
- `drizzle/0000_fresh_the_hood.sql` and `drizzle/0001_furry_ronan.sql` — applied automatically on open.
- `src/lib/money.ts` — integer paise, `computeLandedCost`, `normalizeProductKey`, parsers.
- `src/lib/format.ts` — INR/date formatting (`formatDate` handles both `YYYY-MM-DD` and UTC ISO timestamps in `Asia/Kolkata`; `formatINR` uses 0 decimals for whole rupees and 2 decimals when paise are non-zero).
- `src/lib/negotiation.ts` — deterministic supplier negotiation profile (`< 2` completed marked insufficient), strategy derivation, multi-variable simulator scenarios (no unvalidated probabilities), counteroffer draft generation (omits walk-away), policy evaluation (`approvalThresholdPaise` + `maxUnitPaise`), and multi-factor supplier evaluation.
- `src/lib/requirement-parser.ts`, `src/lib/quote-parser.ts`, `src/lib/benchmark.ts`, `src/lib/auth.ts`, `src/lib/session.ts`, `src/lib/queries.ts`, `src/lib/validation.ts`, `src/lib/status.ts`, `src/lib/outreach.ts`, `src/lib/audit.ts`.

Server actions (`src/app/actions/`)
- `auth.ts`, `requirements.ts`, `suppliers.ts`, `quotes.ts`, `outreach.ts`, `settings.ts`, `negotiations.ts`.
- Every mutation checks role (`viewer` rejected), scopes by `org_id`, recomputes paise totals server-side, writes an audit row inside the transaction, and redirects.
- Manual `"approved"` via `setRequirementStatus` is blocked; approvals flow exclusively through `submitAgreement` (`src/app/actions/negotiations.ts`), enforcing `organizations.approvalThresholdPaise` (owner gate) and `maxUnitPaise` (walk-away + owner override reason).

UI
- `src/app/globals.css` — two-color design system (`#14201A` ink, `#F4F1E9` paper) with `@layer base` properly ordered beneath `@layer components`, wrapped mobile nav, and `.table-compact`.
- `src/components/negotiation-workbench.tsx` — interactive simulator scenarios, live integer-paise what-if preview, scenario-to-counteroffer loading, draft message generator, and copy button.
- `src/components/supplier-evaluator.tsx` — priority toggle (`balanced`, `lowest_cost`, `fastest_delivery`, `verified_terms`) using latest negotiated offers and honest trade-offs.
- `src/app/(app)/app/negotiations/` — negotiations list and conversation/ledger workspace (`[id]/page.tsx`) with supplier profile, editable strategy bounds, round ledger, workbench, and policy gate.
- Dashboard (`app/page.tsx`), Requirement detail (`requirements/[id]/page.tsx`), Supplier intelligence (`suppliers/[id]/page.tsx`), and Settings (`settings/page.tsx`) updated for Phase 2.

Tests
- `tests/money.test.ts`, `requirement-parser.test.ts`, `quote-parser.test.ts`, `benchmark.test.ts`, `auth.test.ts`, `negotiation.test.ts` — pure logic.
- `tests/db.integration.test.ts` — migrations, tenant isolation, landed-cost & negotiation constraints.
- `tests/actions.integration.test.ts` — end-to-end server actions for procurement core and negotiation/policy flow.

Spec Kit
- `specs/001-procurement-core/` and `specs/002-negotiation/` (all tasks checked), `.specify/memory/constitution.md`, `.specify/feature.json`, `docs/ROADMAP.md`.

## Decisions worth remembering

- `approvalThresholdPaise` gates final commercial approvals at or above the configured total: a buyer's submission moves the negotiation to `pending_approval`; only an owner can grant final `agreed` approval.
- Walk-away ceilings (`maxUnitPaise`) block buyer counteroffers before insert and block buyer approvals; supplier asks above walk-away stay in the ledger, and owners can approve them only with an explicit `overrideReason` recorded in `negotiations` and `audit_log`.
- Scenario acceptance probabilities remain omitted from the simulator until a validated prediction model with sufficient historical outcomes exists (PRD §6.7). Scenarios show sample size and the completed-negotiation date range.
- Delivery punctuality and defect rates remain `"Not yet measured"` until Phase 3 adds purchase orders, receipts, and inspections.

## Next

1. Phase 3: purchase lifecycle and memory per `docs/ROADMAP.md` (`specs/003-purchase-lifecycle/`).

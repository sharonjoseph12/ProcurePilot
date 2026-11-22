# Progress

Last updated: 2026-11-22

## Where we are

**Phase 1 — Procurement core: complete.** All of `specs/001-procurement-core/tasks.md` (T001–T037)
is implemented, tested, and building. Phase 2 (negotiation) has not started.

## Checks (last run 2026-11-22)

| Command | Result |
| --- | --- |
| `pnpm typecheck` | clean |
| `pnpm test` | 7 files, 46 tests passing |
| `pnpm lint` | clean (0 errors, 0 warnings) |
| `pnpm build` | success, 15 routes |

Built routes: `/`, `/login`, `/register`, `/app`, `/app/requirements`, `/app/requirements/new`,
`/app/requirements/[id]`, `/app/requirements/[id]/edit`, `/app/suppliers`,
`/app/suppliers/new`, `/app/suppliers/[id]`, `/app/suppliers/[id]/edit`, `/app/audit`,
`/app/settings`, plus `_not-found`.

## What exists

Foundation
- `src/lib/db/schema.ts` — organizations, users, sessions, login_attempts, suppliers,
  requirements, quotes, outreach, audit_log. All child tables carry `org_id`.
- `src/lib/db/index.ts` — opens SQLite (WAL), applies `drizzle/` migrations on open.
  `createDb(path)` for tests (`:memory:`), `getDb()` process singleton.
- `src/lib/db/migrate.ts` + `pnpm db:migrate` for an explicit migration run.
- `src/lib/money.ts` — integer paise, `computeLandedCost`, `normalizeProductKey`, parsers.
- `src/lib/format.ts` — INR/date formatting, `paiseToRupeeInput`, `todayIST`.

Domain
- `src/lib/requirement-parser.ts` — deterministic extraction of quantity/unit, target price,
  delivery date, location, quality notes, specs, with warnings.
- `src/lib/quote-parser.ts` — deterministic quote extraction plus `generateOutreachMessage`,
  which never includes the buyer's target price.
- `src/lib/benchmark.ts` — median/P25/P75, sample-size confidence, quote classification.
- `src/lib/auth.ts` — scrypt hashing, opaque session tokens (stored as SHA-256).
- `src/lib/session.ts` — cookie session, `requireUser`, `requireOwner`, login throttling.
- `src/lib/queries.ts` — every read scoped by `org_id`: dashboard, requirements, suppliers,
  quotes, outreach, benchmark observations, audit log.
- `src/lib/validation.ts`, `action-state.ts`, `status.ts`, `outreach.ts`, `audit.ts`.

Server actions (`src/app/actions/`) — auth, requirements, suppliers, quotes, outreach, settings.
Each validates with Zod, enforces role and tenant, writes an audit row inside the transaction,
then redirects.

UI
- `src/app/globals.css` — the two-color design system (ink `#14201A`, paper `#F4F1E9`):
  shell, cards, stats, tables, badges, benchmark bar, sidebar, auth shell, responsive rules.
- Marketing landing `src/app/page.tsx`; auth pages; app shell with sidebar and role badge.
- Requirement composer with client-side extraction and Web Speech dictation.
- Quote composer with live landed-cost preview.
- Requirement detail: benchmark bar, ranked quote table, source-message disclosures, outreach
  threads with copy-to-clipboard and status transitions.
- Supplier detail: observed metrics only; delivery/quality shown as "not yet measured".

Tests
- `tests/money.test.ts`, `requirement-parser.test.ts`, `quote-parser.test.ts`,
  `benchmark.test.ts`, `auth.test.ts` — pure logic.
- `tests/db.integration.test.ts` — migrations, tenant isolation, landed-cost persistence.
- `tests/actions.integration.test.ts` — real server actions against an in-memory DB with
  `next/headers` and `next/navigation` mocked: register → login → supplier → requirement →
  quote → outreach → audit, plus duplicate email, throttling, viewer denial, foreign-supplier
  rejection, invalid status transition.

Spec Kit
- `specs/001-procurement-core/` (spec, plan, research, data-model, contracts, tasks — all tasks
  checked), `.specify/memory/constitution.md`, `.specify/feature.json`, `docs/ROADMAP.md`.

## Decisions worth remembering

- SQLite + one writer process. `shortcut:` comment in `src/lib/db/index.ts` marks the upgrade
  point (PostgreSQL, Phase 5).
- Deterministic regex parsers in Phase 1; LLM/OCR extraction is Phase 4. Parsers run in the
  browser so the buyer always reviews before saving.
- GST stored in basis points (0–2800). Landed cost = goods + GST (added or extracted) + freight
  + packaging + other, divided by quantity, rounded half-up per line.
- Product key is a normalized product name (`normalizeProductKey`); changing the product name on
  edit changes the price-memory key (the edit page says so).
- `organizations.approvalThresholdPaise` is stored and editable but gates nothing yet — Phase 2.
- Roles are `owner` / `buyer` / `viewer`; viewers can read everything and write nothing.

## Next

1. `git init` and commit Phase 1 (no repository exists yet).
2. Visual pass in a real browser (`pnpm dev`) — the UI has never been eyeballed, only built.
3. Phase 2: negotiation per `docs/ROADMAP.md`. Start with `specs/002-negotiation/`
   (`/speckit-specify`), then plan and tasks.

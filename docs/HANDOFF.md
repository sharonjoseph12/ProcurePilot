# Handoff

Last updated: 2026-12-05 — end of Phase 2 (Negotiation Intelligence).

## State

Working Next.js 16 app implementing Phase 1 (procurement core) and Phase 2 (negotiation intelligence). Build, typecheck, lint, 62 tests, and headless Firefox visual passes across desktop (`1280x900`) and mobile (`375x812`) all pass.

```bash
pnpm install
pnpm db:migrate     # data/procurepilot.db (also applied automatically on open)
pnpm dev
```

Phase 1 and Phase 2 are committed on `main`. Start Phase 3 from a clean working tree.

## Verification status

- Covered by tests (8 files, 62 tests): money math & formatting, requirement & quote parsers, benchmark stats, password hashing, negotiation profile/strategy/simulator/policy/recommendation logic, Drizzle migrations, tenant isolation, and end-to-end server-action flows (auth, suppliers, requirements, quotes, outreach, negotiation rounds, threshold gating, walk-away overrides, viewer denial, cross-org rejection).
- Covered by headless Firefox visual pass (`1280x900` and `375x812`): landing, login, register, overview (empty + populated), suppliers list/new/detail, requirements list/new/detail (with quotes, benchmark bar, outreach, evaluator), negotiations list/workspace (with simulator, counteroffer draft, round ledger, policy gate), settings, and activity.
- Not covered: interactive Web Speech dictation (requires browser mic permission), automated client-bundle E2E test suite in CI (`playwright`).

## Known risks and loose ends

1. **Single-process SQLite.** Fine for one instance. Do not run two writers. Upgrade path (`shortcut:`) is noted in `src/lib/db/index.ts`.
2. **Migration folder resolved from `process.cwd()/drizzle`.** Works with `next start`, breaks if `output: "standalone"` is enabled without `outputFileTracingIncludes: { "/**": ["./drizzle/**"] }`.
3. **Sequential `round_number` inside SQLite transactions.** Relies on SQLite's serialized write transaction (`negotiation.roundCount + 1`); safe under single-writer SQLite, revisit with explicit locking or `MAX(round_number)` in PostgreSQL (Phase 5).
4. **`DUMMY_HASH` in `src/app/actions/auth.ts`** keeps login timing uniform for unknown emails; do not remove it.
5. **Session cookie `secure` flag** follows `NODE_ENV`; override with `SESSION_COOKIE_SECURE=false` only for plain-HTTP local testing.
6. **Parsers are deterministic heuristics.** Pin any new edge case with a failing test in `tests/requirement-parser.test.ts` or `tests/quote-parser.test.ts` before changing them.
7. **Negotiation bounds are snapshotted; evidence reasons are recomputed on read.** Later requirement or history edits change the displayed rationale but never the stored target/walk-away/opening. If evidence must be frozen too, snapshot it on the negotiation row in a later phase.
8. **Empty states are intentional.** No seed data and no demo mode. Never add one.

## Conventions a new agent must follow

- Money in integer paise; GST in basis points. `src/lib/money.ts` only.
- Every query filters `org_id`. Every mutation is a transaction containing its audit row.
- Server actions return `ActionState`; success paths `redirect()`. Never return data.
- Pages are server components; client components only for composers, forms, nav, workbench, evaluator, and copy button.
- Two colors only: ink `#14201A`, paper `#F4F1E9`. Put element resets in `@layer base` in `src/app/globals.css` so `@layer components` is never overridden.
- Follow Ponytail: smallest complete change, no abstractions "for later".

## Files a new agent should read first

`AGENTS.md` → `docs/PROGRESS.md` → `docs/ROADMAP.md` → `.specify/memory/constitution.md` → `specs/002-negotiation/spec.md` → `src/lib/db/schema.ts` → `src/lib/negotiation.ts` → `src/lib/queries.ts`.

# ProcurePilot Constitution

## Core Principles

### I. Production Honesty (NON-NEGOTIABLE)
Every screen, number, and action must be backed by real persisted data or an explicit empty state.
No mock data, no seeded demos, no placeholder buttons, no fake AI, and no function that pretends to work.
A capability that is not implemented is absent from the UI and listed in `docs/ROADMAP.md`.

### II. Deterministic Money and Policy
All money is stored and calculated as integer paise. Landed cost, tax treatment, thresholds, and
approval checks are deterministic, unit-tested, and auditable. An LLM may extract or draft text but
must never compute financial totals or override buyer policy.

### III. Evidence Over Scores
Supplier recommendations, price ranges, and risk signals must show their evidence: sample size,
date range, and confidence. Missing history is displayed as "insufficient evidence", never as a
poor score. Estimates and observed prices are visually distinct.

### IV. Tenant Isolation and Security
Every query is scoped to the authenticated organization. Mutations require an owner or buyer role
and are audit-logged. Passwords use a memory-hard hash, sessions are opaque and httpOnly, and
untrusted input is validated at the boundary.

### V. Smallest Complete Change
Follow Ponytail: prefer deletion, the standard library, and already-installed dependencies over new
abstractions. A change is complete only when its callers, validation, tests, and empty states are
complete. Non-trivial logic (parsers, money math, scoring, policy) ships with tests.

### VI. Phased Delivery and Continuity
Work follows `docs/ROADMAP.md`: spec, plan, tasks, implement, verify, update the progress ledger.
After roughly 100k tokens of work, stop, update `docs/PROGRESS.md` and `docs/HANDOFF.md`, and hand
off with `docs/CONTINUE_PROMPT.md` so a new chat can continue without losing context.

## Design Constraints

- Exactly two brand colors: ink `#14201A` and paper `#F4F1E9`. Hierarchy comes from opacity, weight,
  spacing, and hairlines, not extra hues. Status is always conveyed by text or icon, not color alone.
- Editorial, quiet, high-contrast interface. System fonts, tabular numerals, generous whitespace.
- Responsive from 360px up. Keyboard accessible. Visible focus. Respect `prefers-reduced-motion`.
- Currency is INR, dates are displayed in `Asia/Kolkata`, and quantities always show a unit.

## Technical Constraints

- Next.js App Router + TypeScript + Tailwind CSS, SQLite (WAL) via better-sqlite3, Zod validation.
- Server components read; server actions mutate. No client-side secret or direct database access.
- Required checks before a phase is declared complete: `pnpm typecheck`, `pnpm test`, `pnpm lint`,
  `pnpm build`.
- `shortcut:` comments mark deliberate limits and the condition that requires an upgrade.

## Development Workflow

1. Update or create the feature spec in `specs/NNN-name/`.
2. Produce `plan.md` and `tasks.md` before implementation.
3. Implement in user-story order; tests for parsers, money, policy, and scoring.
4. Verify the required checks and manually exercise the golden path.
5. Update `docs/PROGRESS.md` with what is done, what is next, and any debt.

## Governance

This constitution supersedes convenience. Any violation must be recorded in the plan's Complexity
Tracking table with a simpler alternative and the reason it was rejected. Amendments require a
version bump and a note in `docs/DECISIONS.md`.

**Version**: 1.0.0 | **Ratified**: 2026-11-22 | **Last Amended**: 2026-11-22

# Implementation Plan: Procurement Core

**Branch**: `001-procurement-core` | **Date**: 2026-11-22 | **Spec**: `specs/001-procurement-core/spec.md`

**Input**: PRD §6.1–6.4, §6.8, §6.12, §11, §13; Phase 0 + Phase 1 of `docs/ROADMAP.md`

## Summary

Build the first production vertical slice of ProcurePilot: a multi-tenant workspace where a buyer
captures a purchase requirement in natural language, maintains suppliers, drafts outreach, records
normalized quotes, and compares landed costs against an evidence-backed historical benchmark. The
slice uses deterministic parsers and integer-paise arithmetic; no AI provider is required to operate.

## Technical Context

**Language/Version**: TypeScript 5.9, Node.js 24

**Primary Dependencies**: Next.js (App Router), React 19, Tailwind CSS 4, Zod, better-sqlite3, Drizzle ORM

**Storage**: SQLite in WAL mode at `DATABASE_PATH` (default `./data/procurepilot.db`); PostgreSQL in Phase 5

**Testing**: Vitest for domain logic and in-memory database integration

**Target Platform**: Linux/macOS Node.js server, modern browsers at 360px and up

**Project Type**: Single full-stack web application

**Performance Goals**: Dashboard and requirement pages under 1s locally; all list queries indexed by `org_id`

**Constraints**: Integer paise only; no client-side database access; no secrets in the browser; server
actions validate every input; two brand colors only

**Scale/Scope**: MSME single-organization accounts, dozens of suppliers and hundreds of quotes per
organization in Phase 1

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- Production honesty: only implemented capabilities are routed; no seed data. **PASS**
- Deterministic money/policy: `money.ts` owns all arithmetic and is unit-tested. **PASS**
- Evidence over scores: benchmark returns count/confidence; supplier delivery/quality explicit N/A. **PASS**
- Tenant isolation/security: `requireUser` + `org_id` filters + role checks + audit. **PASS**
- Smallest complete change: single app, server actions, raw SQL via Drizzle, no state library. **PASS**
- Phased delivery: this plan covers Phase 0 + Phase 1 only; later phases documented in roadmap. **PASS**

No violations. No complexity tracking entries required.

## Project Structure

### Documentation (this feature)

```text
specs/001-procurement-core/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
src/
├── app/
│   ├── (auth)/login, register
│   ├── (app)/app/{dashboard, requirements, suppliers, settings, audit}
│   ├── actions/            # server actions per domain
│   ├── layout.tsx, page.tsx, globals.css
├── components/             # server UI + client form primitives
├── lib/
│   ├── db/                 # schema, connection, migration
│   ├── auth.ts, session.ts, audit.ts, validation.ts
│   ├── money.ts, requirement-parser.ts, quote-parser.ts, benchmark.ts
│   └── format.ts
tests/
├── money.test.ts
├── requirement-parser.test.ts
├── quote-parser.test.ts
├── benchmark.test.ts
└── db.integration.test.ts
```

**Structure Decision**: Single Next.js project. Domain logic is framework-free under `src/lib` so it
is testable in isolation. Server actions live in `src/app/actions` and call domain functions. Pages are
server components; only composers and form state are client components.

## Phase 0 — Research

See `research.md`. Decisions: deterministic parsing before LLM, SQLite for single-node Phase 1,
custom opaque sessions instead of an auth dependency, CSS-first two-color design.

## Phase 1 — Design and Contracts

- `data-model.md` defines tables, indexes, and invariants.
- `contracts/actions.md` defines the server-action surface and error behavior.
- `quickstart.md` defines setup and the golden path.

## Phase 2 — Implementation Strategy

1. Foundation: project config, database, migrations, auth, design system, app shell.
2. US5 security workspace: registration, login, roles, settings, audit.
3. US2 suppliers: CRUD and profiles.
4. US1 requirements: parser, composer, confirmation, detail, edit, status.
5. US2 quotes: parser, composer, landed cost, comparison.
6. US4 outreach: message generation and status tracking.
7. US3 benchmark: statistics, confidence, evidence, flags.
8. Dashboard, empty states, polish, tests, verification.

## Complexity Tracking

No violations.

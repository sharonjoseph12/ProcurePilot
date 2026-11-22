# Tasks: Procurement Core

**Input**: `specs/001-procurement-core/`
**Prerequisites**: spec.md, plan.md, research.md, data-model.md, contracts/actions.md

## Phase 1: Setup

- [x] T001 Create Next.js + TypeScript + Tailwind project config (`package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`)
- [x] T002 Add scripts for dev, build, lint, typecheck, test, migrate
- [x] T003 Add `.gitignore`, `.env.example`, README

## Phase 2: Foundational

- [x] T004 Implement SQLite connection, WAL, and idempotent migrations (`src/lib/db/`)
- [x] T005 Implement integer-paise money module and INR/date formatting (`src/lib/money.ts`, `src/lib/format.ts`)
- [x] T006 Implement scrypt password hashing, opaque sessions, login throttling (`src/lib/auth.ts`, `src/lib/session.ts`)
- [x] T007 Implement Zod input schemas (`src/lib/validation.ts`)
- [x] T008 Implement audit helper and org-scoped query helpers
- [x] T009 Build two-color design system and app shell (`src/app/globals.css`, `src/components/`)

## Phase 3: US5 — Secure workspace (P1)

- [x] T010 Registration action creates organization + owner + session
- [x] T011 Login/logout actions with generic errors and throttling
- [x] T012 Auth pages with shared form wrapper
- [x] T013 Protected app layout with role-aware navigation
- [x] T014 Settings page for organization and password
- [x] T015 Audit log page

## Phase 4: US2 — Suppliers (P2)

- [x] T016 Supplier create/update actions with duplicate-name conflict
- [x] T017 Supplier list, create, detail, edit pages
- [x] T018 Supplier observed metrics: quotes, average landed unit, response rate, unmeasured quality/delivery

## Phase 5: US1 — Requirements (P1)

- [x] T019 Deterministic requirement parser with Indian number/price/date support
- [x] T020 Requirement create/update/status actions with confirmation flow
- [x] T021 Composer client component with extract and voice dictation
- [x] T022 Requirement list, detail, edit pages

## Phase 6: US2 — Quotes (P1)

- [x] T023 Deterministic quote parser
- [x] T024 Landed-cost computation with GST inclusive/exclusive handling
- [x] T025 Quote action with tenant checks and audit
- [x] T026 Quote composer, comparison table, tax breakdown

## Phase 7: US4 — Outreach (P2)

- [x] T027 Requirement-specific message generation
- [x] T028 Draft/update outreach actions with timestamps
- [x] T029 Outreach panel on requirement detail

## Phase 8: US3 — Price intelligence (P2)

- [x] T030 Benchmark statistics, confidence, and evidence query
- [x] T031 Benchmark panel, quote flags, source disclosure

## Phase 9: Polish and verification

- [x] T032 Dashboard aggregates and recent activity
- [x] T033 Empty states, error states, accessibility, responsive checks
- [x] T034 Unit tests for money, parsers, benchmark, auth
- [x] T035 Integration test for tenant isolation and landed-cost persistence
- [x] T036 Run typecheck, test, lint, build
- [x] T037 Update `docs/PROGRESS.md`, `docs/HANDOFF.md`, `docs/CONTINUE_PROMPT.md`

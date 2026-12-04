# Implementation Plan: Negotiation Intelligence

**Branch**: `002-negotiation` | **Date**: 2026-12-05 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/002-negotiation/spec.md`

## Summary

Add a deterministic negotiation layer on top of Phase 1 quotes: a strategy snapshot (target,
walk-away, opening offer, evidence), an offer/counteroffer ledger with policy checks, buyer
approval gated by the organization threshold, supplier concession patterns from completed
negotiations, arithmetic trade-offs, and an evidence-gated simulator. No LLM, no new dependency.

## Technical Context

**Language/Version**: TypeScript 5, Next.js 16 App Router, React 19

**Primary Dependencies**: Drizzle ORM + better-sqlite3, Zod, Vitest (all already installed)

**Storage**: SQLite (WAL) at `DATABASE_PATH`; migrations in `drizzle/`

**Testing**: Vitest — pure logic unit tests plus in-memory DB action integration tests

**Target Platform**: Single Node.js server, responsive web from 360px

**Project Type**: Web application (single project)

**Performance Goals**: Strategy and ledger render in under 1 second locally

**Constraints**: Integer paise only; every query scoped by `org_id`; every mutation transactional
with one audit row; two-color design

**Scale/Scope**: One organization per account; a handful of negotiations per requirement

## Constitution Check

*GATE: passed before research; re-checked after design.*

| Principle | How this plan satisfies it |
| --- | --- |
| I. Production Honesty | Every number comes from stored offers or an explicit "insufficient evidence" state. Simulator has no probabilities below threshold. |
| II. Deterministic Money and Policy | Pure `negotiation.ts`; `computeLandedCost` reused; policy checks and approval threshold are deterministic and tested. |
| III. Evidence Over Scores | Strategy and pattern show sample size and date range; insufficient history is labelled, not scored. |
| IV. Tenant Isolation and Security | Every query filters `org_id`; viewer denied; owner required above threshold; audit rows. |
| V. Smallest Complete Change | Two tables, one pure module, one actions file, one page; no new dependency, no abstraction layer. |
| VI. Phased Delivery | Spec, plan, tasks, implement, verify, update the progress ledger. |

No violations. Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/002-negotiation/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/actions.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
src/
├── app/
│   ├── actions/
│   │   └── negotiations.ts          # start, strategy, rounds, approve, reopen, close
│   └── (app)/app/
│       ├── requirements/[id]/page.tsx   # quote table entry points, evaluator, start form
│       └── negotiations/
│           ├── page.tsx             # negotiation directory
│           └── [id]/page.tsx        # strategy, ledger, workbench, approval
├── components/
│   ├── negotiation-workbench.tsx    # simulator + record-offer form (client)
│   ├── supplier-evaluator.tsx       # priority-ranked latest offers (client)
│   └── ui.tsx                       # existing primitives only
└── lib/
    ├── db/schema.ts                 # + negotiations, negotiationRounds
    ├── negotiation.ts               # pure strategy/pattern/policy/simulator logic
    ├── queries.ts                   # org-scoped negotiation reads
    ├── validation.ts                # Zod schemas
    ├── status.ts                    # negotiation status labels/transitions
    └── audit.ts                     # existing helper

drizzle/                             # generated migration 0001
tests/
├── negotiation.test.ts              # pure logic
├── db.integration.test.ts           # constraints + tenant isolation
└── actions.integration.test.ts      # end-to-end actions
```

**Structure Decision**: Single Next.js project, matching Phase 1. Logic lives in `src/lib`, server
actions in `src/app/actions`, pages are server components; only the workbench, evaluator, forms,
nav, and copy button are client components.

## Implementation Order

1. Schema + migration + types.
2. Pure `src/lib/negotiation.ts` with unit tests (strategy, pattern, policy, trade-offs, simulator).
3. Queries (org-scoped) and validation.
4. Server actions + integration tests (tenant, role, threshold, walk-away, audit).
5. Requirement detail entry points + negotiations directory/workspace + simulator/evaluator.
6. Checks, docs, progress ledger.

## Complexity Tracking

No constitution violations.

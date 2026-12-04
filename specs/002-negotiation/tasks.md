# Tasks: Negotiation Intelligence

**Input**: `specs/002-negotiation/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/actions.md

## Phase 1: Setup & Schema Foundation

- [x] T001 Define `negotiations` and `negotiation_rounds` tables, status/actor/kind types, and unique/org indexes per `specs/002-negotiation/data-model.md` (`Negotiation.status`, `Negotiation.target_unit_paise`, `Negotiation.max_unit_paise`, `Negotiation.opening_unit_paise`, `NegotiationRound.round_number`, `NegotiationRound.actor`, `NegotiationRound.kind`) in `src/lib/db/schema.ts`
- [x] T002 Generate SQLite migration (`drizzle/0001_furry_ronan.sql`) via `pnpm exec drizzle-kit generate` and verify migration runs cleanly in `src/lib/db/index.ts`
- [x] T003 [P] Add negotiation status labels and state transitions (`active`, `pending_approval`, `agreed`, `walked_away`, `rejected`) and block manual `"approved"` transition in `src/lib/status.ts` and `src/app/actions/requirements.ts`
- [x] T004 [P] Add Zod schemas for starting negotiations, updating strategy bounds, recording rounds, submitting/deciding agreements, and closing/reopening negotiations in `src/lib/validation.ts`

## Phase 2: Foundational Domain Engine & Queries

- [x] T005 Implement pure deterministic negotiation engine (`buildSupplierNegotiationProfile`, `deriveStrategy`, `buildSimulatorScenarios`, `generateCounterofferMessage`, `evaluatePolicy`, `evaluateSuppliersForRequirement`) using integer paise and `computeLandedCost` in `src/lib/negotiation.ts`
- [x] T006 Implement org-scoped query helpers (`getNegotiations`, `getNegotiationsForRequirement`, `getNegotiationDetail`, `getSupplierNegotiationHistory`, update `getDashboard` with active negotiations and pending approvals) in `src/lib/queries.ts`
- [x] T007 [P] Add comprehensive unit tests covering supplier history confidence (<2 insufficient), strategy bounds, simulator scenarios (zero fabricated probabilities), counteroffer message privacy (walk-away omitted), policy threshold/override rules, and multi-factor recommendation in `tests/negotiation.test.ts`

## Phase 3: User Story 1 & 2 — Strategy, Bounds, and Multi-Variable Round Ledger (P1)

- [x] T008 [US1] Implement `startNegotiation` and `updateNegotiationStrategy` server actions with org/role checks, automatic `negotiating` status transition, and transactional audit logging per `specs/002-negotiation/contracts/actions.md` in `src/app/actions/negotiations.ts`
- [x] T009 [US2] Implement `recordNegotiationRound` server action with `computeLandedCost` recalculation, sequential `NegotiationRound.round_number`, snapshot update, and audit logging in `src/app/actions/negotiations.ts`
- [x] T010 [P] [US1] Add "Negotiate" / "Open negotiation" entry points per quote and negotiation status badges on requirement detail in `src/app/(app)/app/requirements/[id]/page.tsx`
- [x] T011 [P] [US1] Add Negotiations navigation item in `src/components/nav.tsx` and implement the negotiations directory page in `src/app/(app)/app/negotiations/page.tsx`
- [x] T012 [US2] Implement negotiation workspace page showing baseline quote, supplier negotiation profile & evidence disclosure, editable strategy bounds, round-by-round ledger with savings vs initial quote, and policy approval panel in `src/app/(app)/app/negotiations/[id]/page.tsx`

## Phase 4: User Story 3 — Evidence-Gated Negotiation Simulator & Counteroffer Composer (P2)

- [x] T013 [US3] Implement interactive `NegotiationWorkbench` client component with scenario comparison cards (no probabilities), custom what-if calculator using `computeLandedCost`, one-click scenario-to-counteroffer loading, and copyable draft message generation in `src/components/negotiation-workbench.tsx`
- [x] T014 [US3] Wire `NegotiationWorkbench` into the active negotiation section of `src/app/(app)/app/negotiations/[id]/page.tsx`

## Phase 5: User Story 4 — Supplier Evaluation, Recommendations & Policy-Gated Approvals (P1)

- [x] T015 [US4] Implement `submitAgreement`, `returnNegotiationToActive`, and `closeNegotiation` server actions enforcing `evaluatePolicy` (`approvalThresholdPaise` owner gate, `maxUnitPaise` override reason gate, single agreed agreement invariant, atomic `requirements.status = "approved"`) in `src/app/actions/negotiations.ts`
- [x] T016 [P] [US4] Implement `SupplierEvaluator` client component with priority mode selector (`balanced`, `lowest_cost`, `fastest_delivery`, `verified_terms`), latest-offer ranking, and plain-English trade-off explanations in `src/components/supplier-evaluator.tsx`
- [x] T017 [US4] Integrate `SupplierEvaluator` and policy-gated direct quote approval / pending-approval banner into `src/app/(app)/app/requirements/[id]/page.tsx`
- [x] T018 [P] [US4] Update Overview dashboard with ongoing negotiations and pending approvals in `src/app/(app)/app/page.tsx`, update Supplier Detail with negotiation outcomes and concession history in `src/app/(app)/app/suppliers/[id]/page.tsx`, and update Settings approval threshold description in `src/app/(app)/app/settings/page.tsx`

## Phase 6: Verification, Visual Pass & Documentation

- [x] T019 [P] Extend `tests/db.integration.test.ts` with tenant isolation and unique quote-negotiation constraints for `negotiations` and `negotiation_rounds`
- [x] T020 Extend `tests/actions.integration.test.ts` with end-to-end negotiation tests: start negotiation, strategy update, multi-variable counteroffer & supplier round, buyer blocked above `approvalThresholdPaise` (`pending_approval`), owner approval finalizing requirement, walk-away override requirement, viewer denial, and cross-org rejection
- [x] T021 Run `pnpm typecheck && pnpm test && pnpm lint && pnpm build` and verify all routes in headless Firefox (`desktop` + `mobile`)
- [x] T022 Update `docs/PROGRESS.md`, `docs/ROADMAP.md`, `docs/HANDOFF.md`, and `docs/CONTINUE_PROMPT.md` with Phase 2 status and verified results

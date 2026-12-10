# Tasks for Supplier Sourcing

- [x] T001 [US1] Test and implement evidence ranking and search in `src/lib/supplier-sourcing.ts` and `tests/supplier-sourcing.test.ts`.
- [x] T002 [US1] Add workspace-scoped same-product PO aggregation in `src/lib/queries.ts` and verify issuance and tenant scope in `tests/actions.integration.test.ts`.
- [x] T003 [US1] Add search, selection evidence and empty states to `src/app/(app)/app/requirements/[id]/page.tsx` and `src/components/outreach-supplier-field.tsx`.
- [x] T004 Verify repository checks and the requirement-to-outreach flow, and update `docs/PROGRESS.md` and `docs/HANDOFF.md`.

Complete T001 and T002 before T003, then run T004.

Verified with 98 tests, typecheck, lint, a direct Turbopack production build, and a Firefox sourcing-to-outreach rehearsal.

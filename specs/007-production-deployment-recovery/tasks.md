# Tasks for Production Deployment and Recovery

Use [plan.md](plan.md), [spec.md](spec.md), and the [operations contract](contracts/operations.md).

## Phase 1 — Setup

- [x] T001 Define deployment inputs, trusted operator access, and isolated rehearsal paths in `docs/DEPLOYMENT_RUNBOOK.md`.

## Phase 2 — Foundation

- [x] T002 Read the applicable installed Next.js route-handler guide. Add a non-initializing production readiness check with redacted failures in `src/app/api/health/route.ts`, and verify missing database or upload storage in `tests/hardening-scale.test.ts`.

## Phase 3 — US1 Launch and Verify (P1)

Deploy behind HTTPS, then verify buyer access, persistence after restart, viewer restrictions and isolation.

- [x] T003 [P] [US1] Configure a loopback-only Linux service with persistent storage preflight and restart behavior in `ops/procurepilot.service`. Document TLS, explicit migration and release evidence in `docs/DEPLOYMENT_RUNBOOK.md`, following `data-model.md` for `DeploymentRecord.release` and `DeploymentRecord.readyAt`.
- [x] T004 [P] [US1] Implement the org-scoped original-document lookup and safe attachment response in `src/lib/queries.ts`, `src/lib/document-extract.ts` and `src/app/api/documents/[id]/route.ts`. Cover authenticated retrieval, unauthenticated access, cross-tenant denial, and missing or unsafe paths in `tests/deployment-recovery.test.ts`.
- [x] T005 [US1] Link existing document cards to the authenticated route in `src/app/(app)/app/inbox/page.tsx`. Perform the HTTPS deployment and restart rehearsal in `specs/007-production-deployment-recovery/quickstart.md`.

## Phase 4 — US2 Restore Records and Uploads (P1)

Restore a selected published backup in isolation, open the original through the app, and reject an incomplete or damaged bundle.

- [x] T006 [US2] Extend snapshot verification to count every application table and check database integrity and relationships in `src/lib/backup.ts`. Implement validated manifest creation and committed-reference copying in `src/lib/db/recovery.ts` using `data-model.md` for `RecoveryPoint.capturedAt`, `RecoveryPoint.databaseSha256`, `RecoveryPoint.rowCounts`, and `RecoveryPoint.documents`.
- [x] T007 [US2] Implement the create and isolated restore commands in `src/lib/db/recovery.ts` and `package.json`. Validate the downloaded bundle before rebasing verified document paths in the isolated database. Cover empty data, concurrent uploads, tampering, missing files, and pre-existing targets in `tests/deployment-recovery.test.ts`.
- [x] T008 [US2] Publish only verified bundles from private staging with overlap protection in `ops/backup.sh`. Propagate the manifest capture time to restic's snapshot time and tag the exact snapshot eligible only after successful backup. Follow `data-model.md` for `RecoveryPoint.snapshotId`.
- [x] T009 [US2] Document scheduled publication, restore, and failed-run handling in `docs/DEPLOYMENT_RUNBOOK.md`. Rehearse corruption rejection, interrupted publication, and restored buyer download through `specs/007-production-deployment-recovery/quickstart.md`, recording `RestoreDrill.snapshotId`, `RestoreDrill.elapsedMs`, and `RestoreDrill.passed` per `data-model.md`.

## Phase 5 — US3 Detect Service and Backup Failures (P2)

Verify external readiness and stale-backup alerts using an isolated rehearsal environment.

- [x] T010 [US3] Implement the off-host HTTPS and eligible snapshot freshness probes in `ops/monitor.sh`. Use the configured alert destination for unavailable readiness, stale or missing backups, and failed repository queries. Cover threshold boundaries and partial snapshot exclusion with isolated shell checks.
- [x] T011 [US3] Document separate-host scheduling and alert configuration in `docs/DEPLOYMENT_RUNBOOK.md`. Exercise both five-minute alert targets via `specs/007-production-deployment-recovery/quickstart.md`.

## Phase 6 — Verification and Handoff

- [x] T012 Run `pnpm typecheck && pnpm test && pnpm lint && pnpm build` from the project root and record results in `docs/PROGRESS.md`.
- [ ] T013 Complete the seven-day freshness observation and independent operator rehearsal from `specs/007-production-deployment-recovery/quickstart.md`. Record results and any outstanding production dependencies in `docs/PROGRESS.md`, `docs/HANDOFF.md`, and `docs/CONTINUE_PROMPT.md`.

## Dependencies and Parallel Opportunities

- Setup precedes the readiness change. T003 and T004 can proceed independently, and T005 needs both.
- Snapshot and CLI work can begin after the deployment inputs are defined. T007 follows T006, T008 follows T007, and T009 uses the T005 download flow for the buyer proof.
- Monitoring integration follows the readiness and publication contracts. T010 requires T002 and T008, and T011 follows T010.
- T012 can run once code is integrated. T013 requires all stories and access to the production-equivalent environment.

## Implementation Strategy

Verify US1 as the first deployment increment. Add US2 for recoverability, then US3 for ongoing detection. Close the phase after the release checks and environment-dependent acceptance evidence pass.

## Verification evidence

Local HTTPS and restic rehearsals passed. The default Turbopack production build passed when invoked directly with the approved Node runtime after the pnpm-wrapped build hit a worker port restriction. T013 remains open for the approved production-equivalent host, remote repository and alert destination, seven-day observation, and independent operator rehearsal.

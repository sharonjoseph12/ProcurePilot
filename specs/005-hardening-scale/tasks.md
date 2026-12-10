# Tasks: Hardening and Scale

**Input**: `specs/005-hardening-scale/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/actions.md

## Phase 1: Schema, Migration & Validation

- [x] T001 Update `organizations` (SSO metadata) and `users` (`disabledAt`) and add `invitations`, `rate_limits`, and `system_events` tables/indexes in `src/lib/db/schema.ts`
- [x] T002 Generate SQLite migration (`drizzle/0004_*.sql`) via `pnpm exec drizzle-kit generate`
- [x] T003 [P] Add Zod schemas (`inviteMemberSchema`, `acceptInviteSchema`, `updateMemberRoleSchema`, `toggleMemberStatusSchema`, `ssoConfigSchema`) in `src/lib/validation.ts`

## Phase 2: Security, Observability, Backups & PostgreSQL Readiness

- [x] T004 Update `src/lib/session.ts` (`isNull(users.disabledAt)` check, `revokeUserSessions`, `revokeOtherUserSessions`, `getActiveSessionTokenHash`) and fix `changePassword` in `src/app/actions/settings.ts` to terminate prior sessions
- [x] T005 [P] Implement durable rate limiting (`consumeRateLimit`) in `src/lib/rate-limit.ts` and structured logger + `system_events` writer in `src/lib/observability.ts`
- [x] T006 [P] Implement online SQLite backup & restore verification (`createSqliteBackup`, `verifyBackupAndRestoreDrill`) in `src/lib/backup.ts` and CLI scripts in `src/lib/db/backup.ts` / `src/lib/db/restore.ts` (`package.json` scripts)
- [x] T007 [P] Implement full PostgreSQL schema (`src/lib/db/postgres-schema.ts`) covering all 22 tables + topological SQL exporter (`src/lib/db/pg-export.ts`) + CLI script `pnpm db:pg-export`
- [x] T008 Update `src/lib/queries.ts` with `getTeamMembers`, `getPendingInvitations`, `getActiveSessionCount`, `getSsoConfig`, and `getSystemEvents` scoped by `org_id`

## Phase 3: Endpoints, Actions & UI

- [x] T009 Implement `src/app/actions/team.ts` (`inviteTeamMember`, `revokeInvitation`, `updateMemberRole`, `setMemberDisabled`, `acceptInvitation`, `revokeOtherSessions`, `updateSsoConfig`)
- [x] T010 [P] Implement `GET /api/health` in `src/app/api/health/route.ts` and wire `consumeRateLimit` + `logSystemEvent` into `src/app/api/webhooks/inbound/route.ts`
- [x] T011 [P] Build public invitation acceptance page `src/app/invite/[token]/page.tsx` and error boundaries `src/app/error.tsx` & `src/app/(app)/app/error.tsx`
- [x] T012 Update `src/app/(app)/app/settings/page.tsx` with Team & Access management, Active Sessions revocation, SSO & Domain Readiness, and owner System Events / Operations panels; harden security headers (`CSP`, `CORP`) in `next.config.ts` and update `.env.example`

## Phase 4: Verification, Load Smoke Test & Runbook

- [x] T013 [P] Author `docs/DEPLOYMENT_RUNBOOK.md` covering env setup, backups, restore drills, SLO monitoring, incident response, and PostgreSQL cutover
- [x] T014 Add `tests/hardening-scale.test.ts` and update `tests/db.integration.test.ts` + `tests/actions.integration.test.ts` testing team invites, RBAC/last-owner guards, session invalidation, rate limiting, `/api/health`, backup & restore drill, PostgreSQL schema/export parity, and 100-op WAL concurrency smoke load
- [x] T015 Run `pnpm typecheck && pnpm test && pnpm lint && pnpm build`, verify live `/app/settings`, `/invite/[token]`, `/api/health`, and CSP compatibility in headless Firefox, and update `docs/PROGRESS.md`, `docs/ROADMAP.md`, `docs/HANDOFF.md`, `docs/CONTINUE_PROMPT.md`

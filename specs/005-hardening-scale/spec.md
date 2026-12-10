# Feature Specification: Hardening and Scale

**Feature Branch**: `005-hardening-scale`  
**Created**: 2026-12-05  
**Status**: Active  
**Input**: Phase 5 of `docs/ROADMAP.md` & `ProcurePilot_PRD.md` (§12 Non-Functional Requirements — Performance, Reliability, Security, Scalability): multi-user invitations, RBAC & session lifecycle, SSO readiness, backup/restore drills, PostgreSQL cutover schema & export tooling, rate limiting, observability, security headers, load tests, and deployment runbook.

## User Scenarios & Testing

### User Story 1 — Multi-user team invitations, role controls, and session revocation (Priority: P1)

Workspace owners invite additional team members (`owner`, `buyer`, or `viewer`) via expiring single-use invite links, update member roles, disable departed users cleanly (revoking all active sessions immediately), and sign out other active devices on password change or manual revocation.

**Independent Test**: Owner creates an invite for a buyer, buyer accepts at `/invite/[token]` and receives an isolated session in the same org; owner promotes/demotes roles while prevented from removing or disabling the last active owner; disabling the buyer immediately invalidates their active session on the next request; changing password revokes all existing sessions before creating a fresh one.

### User Story 2 — Verified backup, restore drill, and PostgreSQL cutover readiness (Priority: P1)

Operators can run an online atomic database backup (`pnpm db:backup`), run a verified restore drill (`pnpm db:restore` / `verifyBackupAndRestoreDrill`) that validates `PRAGMA integrity_check`, foreign keys, SHA-256 digest, and row counts, and export a deterministic topologically-ordered PostgreSQL DDL + data bundle matching the relational schema (`drizzle-orm/pg-core`).

**Independent Test**: Automated integration test writes real data to a temp SQLite database, takes an online backup, corrupts nothing, runs `verifyBackupAndRestoreDrill` to a separate restore target path, confirms zero FK/integrity errors and matching row counts, and verifies `postgres-schema.ts` + PG SQL export parity across all 22 tables.

### User Story 3 — Health endpoint, durable rate limiting, observability, and security headers (Priority: P2)

Operators monitor application readiness via `GET /api/health`, protect `/api/webhooks/inbound` and `/invite/[token]` with durable DB-backed rate limits (`429`), review structured `system_events` logs in owner settings, recover cleanly via Next.js error boundaries, and serve hardened security headers (`CSP`, `X-Content-Type-Options`, `X-Frame-Options`, `CORP`) without breaking hydration.

**Independent Test**: Health endpoint returns HTTP 200 `{ status: "ok" }` with DB latency and integrity status; exceeding rate limit on `/api/webhooks/inbound` triggers HTTP `429` with `Retry-After` and records a telemetry event; Firefox browser renders the full workspace with zero console/CSP errors.

### User Story 4 — Concurrency/load smoke test & production deployment runbook (Priority: P3)

Engineers can validate SQLite WAL write/read latency under concurrent burst load (`tests/hardening-scale.test.ts`) and follow `docs/DEPLOYMENT_RUNBOOK.md` for provisioning, backup scheduling, restore drills, SLO monitoring, secret rotation, and PostgreSQL scaling.

## Functional Requirements

- **FR-001**: System MUST support single-use hashed-token team invitations (`invitations`) scoped to an organization, expiring in 7 days, revocable by owners, and enforcing global email uniqueness and password policy on acceptance.
- **FR-002**: Owners MUST be able to change member roles (`owner`, `buyer`, `viewer`) and disable/re-enable accounts, with server-enforced guards forbidding removing or disabling the last active `owner` in an organization and invalidating sessions of disabled accounts immediately.
- **FR-003**: Password changes and explicit session revocation MUST delete existing DB session rows for that user before issuing any new session.
- **FR-004**: Owners MUST be able to view and configure workspace SSO readiness metadata (`ssoDomain`, `ssoProvider`, `ssoIssuerUrl`, `ssoEnabled`) with strict `https://` validation and no simulated IdP buttons when external OIDC env credentials are unset.
- **FR-005**: System MUST provide durable fixed-window DB rate limiting (`rate_limits`) applied to inbound webhooks and invite acceptance, plus persisted error/diagnostic logs (`system_events`) visible only to `owner` users and scrubbed of secrets.
- **FR-006**: System MUST expose `GET /api/health` reporting database connectivity, integrity check status, and query latency in milliseconds without leaking tenant data or credentials.
- **FR-007**: System MUST provide online SQLite backup (`pnpm db:backup`), verified restore (`pnpm db:restore`), and complete PostgreSQL schema parity (`src/lib/db/postgres-schema.ts` + topologically-ordered SQL exporter) alongside `docs/DEPLOYMENT_RUNBOOK.md`.
- **FR-008**: Security headers in `next.config.ts` MUST enforce strict framing, content-type sniffing protection, cross-origin isolation policies, and a valid CSP verified in headless Firefox.

## Key Entities

- **Invitation**: `id`, `orgId`, `email`, `role`, `tokenHash`, `invitedBy`, `expiresAt`, `acceptedAt`, `revokedAt`, `createdAt`.
- **RateLimit**: `key`, `count`, `resetAt`.
- **SystemEvent**: `id`, `orgId`, `level`, `event`, `requestId`, `entityType`, `entityId`, `durationMs`, `message`, `detail`, `createdAt`.
- **Organization (SSO fields)** & **User (`disabledAt`)**.

## Success Criteria

- **SC-001**: Disabled users and pre-password-change sessions fail `getSessionUser()` cleanly (`null`) on the very next call.
- **SC-002**: Online backup + restore drill passes `PRAGMA integrity_check === "ok"` and `PRAGMA foreign_key_check === []` with 100% row-count parity across all workspace tables.
- **SC-003**: `100` concurrent read/write operations complete without `SQLITE_BUSY` failures under the configured WAL / busy timeout SLO (`< 2000ms` total in test).
- **SC-004**: `pnpm typecheck && pnpm test && pnpm lint && pnpm build` and live headless Firefox verification pass with zero warnings or CSP console errors.

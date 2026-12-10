# Implementation Plan: Hardening and Scale

**Branch**: `005-hardening-scale` | **Date**: 2026-12-05 | **Spec**: `specs/005-hardening-scale/spec.md`

## Summary

Implement Phase 5 (Hardening and Scale): multi-user team invitations, role controls, account disabling with instant session invalidation, real multi-session revocation on password change, workspace SSO readiness metadata, durable DB rate limiting (`rate_limits`), structured JSON + persisted error telemetry (`system_events`), `GET /api/health`, Next.js error boundaries, tightened CSP security headers, online SQLite `.backup()` & verified restore drill scripts, complete `drizzle-orm/pg-core` PostgreSQL schema & topological data exporter, concurrency/load tests, and production deployment runbook.

## Technical Context

**Language/Version**: TypeScript 5.9, Node.js 24 (`better-sqlite3` `.backup()`, `drizzle-orm/pg-core` already present; zero external package installs)  
**Storage**: SQLite WAL (`drizzle/0004_*.sql`) + PostgreSQL schema parity (`src/lib/db/postgres-schema.ts`)  
**Testing**: Vitest (team invites/RBAC, session invalidation, rate limiting, `/api/health`, backup & restore drill, PG export parity, 100-op concurrency/load SLO) + live headless Firefox verification (zero CSP violations)

## Constitution Check

- Production honesty: OIDC SSO readiness reflects real env (`OIDC_ISSUER_URL` / `OIDC_CLIENT_ID`) and workspace config without fake SSO login buttons; backup/restore exercises real `.backup()` and SQLite integrity pragmas. **PASS**
- Deterministic money/policy: Preserved without changes; team RBAC protects last active `owner` from self-demotion/disablement. **PASS**
- Tenant isolation/security: Invitations, team members, active sessions, SSO settings, and `system_events` filtered by `org_id`; invite secrets stored as SHA-256 hashes; disabled users rejected on every `getSessionUser()` lookup. **PASS**
- Smallest complete change: Single `team.ts` actions module, `rate-limit.ts`, `observability.ts`, `backup.ts`, `postgres-schema.ts`, `pg-export.ts`, `/api/health`, `/invite/[token]`, error boundaries, and targeted Settings panels. **PASS**

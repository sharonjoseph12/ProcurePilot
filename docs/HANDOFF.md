# Handoff

Last updated: 2026-12-10. Spec `007-production-deployment-recovery` is implemented and locally verified. The remaining item is T013 in `specs/007-production-deployment-recovery/tasks.md`, which requires an approved host, TLS hostname, remote backup repository, and alert destination. Then collect seven days of backup freshness and complete an independent operator rehearsal using `docs/DEPLOYMENT_RUNBOOK.md`.

Latest commits are two audit hardening passes. The first covered orders, integration, and extraction and added migration `drizzle/0006_broad_luke_cage.sql` (partial unique index on `organizations.whatsapp_phone_id`). The second covered auth, validation, negotiation, queries, and health: safe-integer money parsing, IP-keyed login lockout, real calendar-date validation, health-check caching, `Net 30` credit parsing, cancelled-requirement inbox filtering, transactional invite acceptance, and stale override-reason clearing.

## State

ProcurePilot MVP & Hardening (Phases 0–5) are implemented cleanly on Next.js 16 + TypeScript + Tailwind 4 + Drizzle ORM + Zod:
- Core procurement loop, price benchmark memory, supplier-specific negotiation strategy/simulator/policy approvals, purchase orders, 4-way reconciliation, verified supplier memory.
- PDF/image upload extraction with mandatory review (`document-extract.ts`), optional LLM extraction/drafting (`llm.ts`), WhatsApp/Email dispatch & idempotent `/api/webhooks/inbound`, persisted notifications, and `/app/inbox`.
- Team invitations (`/invite/[token]`), RBAC & last-owner protections (`team.ts`), instant session invalidation on disable/password change, durable DB rate limiting, `/api/health`, secret-scrubbed `system_events`, CSP + CORP security headers, online SQLite `.backup()` & restore drill, full `drizzle-orm/pg-core` schema + SQL exporter, printable PO view (`@media print` + `PrintButton`), formula-safe `/api/orders/export` CSV endpoint, and `docs/DEPLOYMENT_RUNBOOK.md`.

```bash
pnpm install
pnpm db:migrate
pnpm typecheck && pnpm test && pnpm lint && pnpm build
```

## Verification status

On 2026-12-10, `pnpm typecheck`, `pnpm test`, `pnpm lint`, and `pnpm build` all passed in this workspace (15 test files, 106 tests, 24 app/API routes). Local HTTPS verification used isolated SQLite and upload paths, an encrypted local restic repository, and a local alert receiver. See `docs/PROGRESS.md` for the checks.

- **Automated tests (15 files, 106 tests)**: PO CSV serialization and export, pure domain/parsers, LLM guardrails, channel normalization/HMAC, DB bootstrap and isolation, end-to-end server actions & webhooks, team invitations & session revocation, durable `429` rate limit, `/api/health`, online backup + restore drill integrity/parity, PostgreSQL SQL export parity, and 100-op WAL concurrency load check.
- **Browser & CLI verification (headless Firefox Marionette + `tsx`)**: verified `/api/health` (`200`, CSP/CORP headers), `/app/settings` (team invite creation, SSO & telemetry panels, zero CSP violations, `0px` horizontal overflow), `/invite/[token]` buyer onboarding & non-owner RBAC lockout, plus live CLI execution of `pnpm db:backup`, `pnpm db:restore`, and `pnpm db:pg-export`.
- **Not executed offline**: live external API calls to third-party endpoints (Gemini, OpenAI, Meta WhatsApp Cloud API, Resend, external OIDC IdP, live PostgreSQL TCP server — no network / `pg` runtime package inside sandbox).

## Known risks and loose ends

1. **Deployment rehearsal is outstanding**: all local code and checks pass, but T013 still needs an approved host, HTTPS origin, off-host backup repository, alert destination, and second operator.
2. **PostgreSQL driver cutover**: `src/lib/db/postgres-schema.ts` and `pnpm db:pg-export` are ready and typechecked via `drizzle-orm/pg-core`; when deploying against live PostgreSQL (`DATABASE_URL`), run `pnpm add pg` and swap `src/lib/db/index.ts` per `docs/DEPLOYMENT_RUNBOOK.md`.
3. **Upload storage in multi-instance setups**: Local `UPLOAD_DIR` disk staging suits single-node deployments; mount shared storage or migrate to S3/GCS when horizontally scaling.
4. **OIDC SSO UI flow**: `ssoDomain` / `ssoIssuerUrl` metadata & env detection (`OIDC_ISSUER_URL`, `OIDC_CLIENT_ID`) are stored and validated; live OIDC callback handshake should be wired when an enterprise IdP client secret is provisioned.

## Key files for maintenance

`AGENTS.md` → `docs/PROGRESS.md` → `docs/DEPLOYMENT_RUNBOOK.md` → `src/lib/db/schema.ts` → `src/lib/db/postgres-schema.ts` → `src/lib/backup.ts` → `src/app/actions/team.ts` → `src/app/api/health/route.ts` → `src/app/(app)/app/settings/page.tsx`.

## Spec 007 entry points

- `ops/procurepilot.service`, `src/app/api/health/route.ts` and `src/app/api/documents/[id]/route.ts` serve deployment and buyer access.
- `src/lib/db/recovery.ts`, `ops/backup.sh` and `ops/monitor.sh` create, publish, verify and monitor recovery points.
- `specs/007-production-deployment-recovery/quickstart.md` defines the pending hosted verification.

## Spec 008 entry points

PRD §6.2 workspace supplier sourcing is complete. The requirement page calls `getSourcingOrderHistory` in `src/lib/queries.ts` and `findSourcingSuppliers` in `src/lib/supplier-sourcing.ts`. The selected supplier evidence is shown by `src/components/outreach-supplier-field.tsx`. The hosted verification for spec 007 remains open.

## Spec 009 entry points

`recordOutreachFollowUp` in `src/app/actions/outreach.ts` writes manual contact attempts and audit rows. The history query is `getOutreachFollowUpsForRequirement` in `src/lib/queries.ts`, and the requirement page renders the form and history. Apply `drizzle/0005_outreach_follow_ups.sql` and `drizzle/0006_broad_luke_cage.sql` with `pnpm db:migrate` before deploying. Local verification covered prior-version migration, retry deduplication, workspace isolation, Firefox, PostgreSQL export and SQLite restore. Public supplier discovery awaits an approved provider.

## Spec 010 entry points

`src/components/nav.tsx` and `src/app/globals.css` own mobile sheet motion and the two-color shell. `src/app/(app)/app/page.tsx` and `src/lib/queries.ts` own the updated Overview. `src/lib/channels.ts` and `src/app/api/webhooks/inbound/route.ts` classify and route explicit supplier delay notices. See `specs/010-workspace-polish/coverage.md` for remaining PRD work and external verification. No database migration was introduced by this spec.

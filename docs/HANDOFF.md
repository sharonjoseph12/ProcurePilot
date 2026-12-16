# Handoff

2026-12-15 · Spec 022. Applied `drizzle/0009_reply_revisions.sql` locally. Follow `docs/DEPLOYMENT_RUNBOOK.md` for other installations. Schema and export ordering in `src/lib/db/schema.ts` and `src/lib/db/postgres-schema.ts`. `src/lib/queries.ts`, `src/lib/conversations.ts`, `src/app/(app)/app/inbox/page.tsx` and `src/app/(app)/app/negotiations/[id]/page.tsx` connect a pending supplier reply to an active negotiation. Existing requirement matches must agree. A known supplier with no requirement match allows manual selection. `src/lib/reply-revision.ts`, `src/lib/requirement-parser.ts` and `src/components/negotiation-workbench.tsx` suggest editable terms and require buyer confirmation. Tax and validity changes need a new quote. Source identity and one-time handling are enforced in `src/app/actions/negotiations.ts` and `src/app/actions/integrations.ts`. Tests in `tests/reply-revision.test.ts`, `tests/actions.integration.test.ts` and `tests/hardening-scale.test.ts`. Typecheck, 147 tests, lint and build passed. Checked desktop and mobile renders with isolated test input. Next rehearse concurrent browser sessions. Live email, WhatsApp and PostgreSQL deployment remain unverified.

2026-12-15 · Spec 021. Read `specs/021-buying-queue/tasks.md`. The scoped query in `src/lib/queries.ts` selects the latest supplier revision and most recent pending reply for the same supplier and requirement. `src/lib/buying-queue.ts` ranks live quote and order deadlines within two calendar days first using IST. `src/components/buying-queue.tsx`, `src/app/globals.css` and `src/app/(app)/app/negotiations/page.tsx` expose four views. Delivery timing is advisory in `src/app/(app)/app/negotiations/[id]/page.tsx` and `src/components/agreement-sheet.tsx`. No migration. See `tests/db.integration.test.ts` and `tests/actions.integration.test.ts`. Checked the four rendered filters and 360px and 1080px layouts locally. Next test authenticated sessions, then add explicit source attachment for a reviewed supplier revision. The inbox link identifies a candidate message, never proof of acceptance. Typecheck, 144 tests, lint and production build passed. No live provider checks.

2026-12-15 · Spec 020. Active work in `src/app/(app)/app/negotiations/[id]/page.tsx` and `src/components/negotiation-workbench.tsx` uses the latest supplier offer, falling back to the quote. The ledger and approval gate remain separate. `src/lib/negotiation.ts` distinguishes budget-safe unit rounding from nearest historical estimates. `src/app/actions/negotiations.ts` checks expectedRound inside the transaction. See `tests/negotiation.test.ts` and `tests/actions.integration.test.ts`. No migration. Typecheck, 141 tests, lint and build passed. Checked static workbench renders at 360 and 1080 pixels. Next exercise draft switching in two authenticated browser sessions, then link supplier revisions to their source replies. Live provider delivery remains unverified. Keep presentation work paused.

2026-12-15 · Spec 019. Start with `docs/BUYER_STRATEGY.md`. Test repeat garment purchases with five firms. The price is a pilot hypothesis. `src/lib/buyer-outcomes.ts` ranks open monetary discrepancies and uses `src/lib/evidence.ts` for invoice-verified outcomes. `src/lib/queries.ts` reads scoped reconciliations, inspections and originating quotes. Overview uses `src/components/buyer-outcomes.tsx` in `src/app/(app)/app/page.tsx`. Follow Review invoice to `src/app/(app)/app/orders/[id]/page.tsx`. Supplier drafts are manual. `src/app/actions/orders.ts` and `src/lib/validation.ts` guard against stale resolution. See `tests/buyer-outcomes.test.ts` and `tests/actions.integration.test.ts`. No migration. Next establish credit-note evidence and partial settlements. Do not treat flags, resolution notes or price changes as recovered cash. Provider setup is outstanding.

2026-12-15 · Spec 018. Review versions in `src/lib/agreement-review.ts` bind role, supplier, requirement, round, costs and approval rules. `src/app/actions/negotiations.ts` rechecks inside an immediate transaction. `src/components/agreement-sheet.tsx` and `src/app/globals.css` provide the review in `src/app/(app)/app/requirements/[id]/page.tsx` and `src/app/(app)/app/negotiations/[id]/page.tsx`. Product, unit and quantity are fixed after the first quote in `src/app/actions/requirements.ts`, `src/components/requirement-composer.tsx` and `src/app/(app)/app/requirements/[id]/edit/page.tsx`. Tests in `tests/actions.integration.test.ts` and `tests/csv.test.ts`. All four checks and local AI checks passed. No migration. Next address source links for revised offers and rehearse two browser sessions editing a live review in an isolated workspace. Provider onboarding still pending.

Provider follow-up · See `src/lib/channels.ts`, `src/app/api/webhooks/inbound/route.ts`, `src/app/(app)/app/settings/page.tsx`, `tests/contact.test.ts`, `.env.example` and `docs/DEPLOYMENT_RUNBOOK.md`. Localhost only. A private WHATSAPP_VERIFY_TOKEN is present in ignored local configuration. Never print or commit it. Direct Meta requires WHATSAPP_ORG_ID and a matching saved phone ID for inbound. Resend requires RESEND_INBOUND_ORG_ID even for outbound and invitations. WaCRM uses its own WACRM_ORG_ID. Next arrange approved provider accounts and HTTPS hosting. Confirm live delivery separately.

2026-12-14 · Spec 017. Apply `drizzle/0008_supplier_conversations.sql` through the existing Drizzle migrator. See `src/app/api/webhooks/inbound/route.ts` for same-channel unique open outreach suggestions, `src/app/actions/integrations.ts` for confirmed links and stale dispatch checks and `src/app/actions/outreach.ts` for private batches of up to 25. Manual handoffs in `src/components/contact-supplier.tsx` share saved text with the selected app when opened. Buyers must mark manual sends themselves.

Open `/app/inbox?view=conversations`. See `src/lib/conversations.ts`, `src/components/supplier-conversations.tsx` and `src/components/thread-question.tsx`. Existing unlinked messages remain in Supplier replies. AI receives only a priority. Current conversation snapshots refresh on navigation. No automatic sending. Tests in `tests/actions.integration.test.ts` and `tests/contact.test.ts`. All four checks and seven AI prompts passed. Next verify signed provider delivery and reply routing with consented test accounts and public HTTPS. Add explicit reply-to IDs and links to revised offers before enabling more automation.

2026-12-14 · Spec 016. See `docs/PRODUCT_RESEARCH.md` for the proposed pilot. `src/lib/offer-review.ts` checks original validity through the end of the IST day, supplier round evidence and minimums. `src/lib/queries.ts` joins the latest round. `src/lib/negotiation.ts` ranks eligible order totals. `src/app/actions/negotiations.ts` checks both agreement entry points. Review `src/components/supplier-evaluator.tsx`, `src/components/negotiation-workbench.tsx`, `src/app/globals.css`, `src/app/(app)/app/requirements/[id]/page.tsx` and `src/app/(app)/app/negotiations/[id]/page.tsx`. Regression coverage in `tests/offer-review.test.ts`, `tests/negotiation.test.ts` and `tests/actions.integration.test.ts`. All four checks passed. No migration.

Next proposed work is source-linked supplier revisions and transactional version checks for stale approvals. An expired quote currently needs replacement, a commercial note requires a subsequent supplier offer and recordings are human assertions. Do not assume that a later quote cancels an earlier one. Live WhatsApp and email delivery and offline multilingual testing still need evidence.

2026-12-14 · Spec 015 follow-up. The source table and daily median live in `src/components/price-timeline.tsx`, `src/lib/benchmark.ts` and `src/lib/queries.ts`. See `src/components/quote-composer.tsx` and `src/app/actions/quotes.ts` for extraction resets and attachment checks. Rehearse by opening a requirement with multiple dated prices, expanding View price sources, then choosing a supplier after extraction. Keep live provider delivery separate from local checks.

Spec 015 adds `drizzle/0007_price_history.sql`, `src/app/actions/history.ts`, `src/components/history-import.tsx`, `src/components/chat-import.tsx`, `src/lib/imports.ts`, `src/lib/ocr.ts`, `scripts/read-image.mjs`, `src/components/spend.tsx` and `src/components/value-chart.tsx`. The local workspace migration is applied. Deploy with Poppler and the OCR script. Consult `docs/COMPETITION.md` for upload limits and review steps. Review real consented inputs with a buyer before relying on extraction.

Latest work is `specs/014-competition-tools/tasks.md`. See `docs/COMPETITION.md` for the competition walkthrough. Voice uses `scripts/voice-setup.sh`, `src/lib/voice.ts`, `src/app/actions/voice.ts` and `src/components/voice-input.tsx`. Check `src/lib/evidence.ts`, `src/lib/reply.ts`, `src/components/privacy-panel.tsx`, `src/components/negotiation-workbench.tsx` and `tests/competition.test.ts`. The ignored `.local-ai/` directory now includes whisper.cpp and Whisper small. Next, rehearse with consented local-language supplier recordings and Wi-Fi off. No live provider credentials or external messages were used.

Spec 013 verified locally. See `docs/COMPETITION.md`, `scripts/local-ai.sh`, `scripts/check-local-ai.mjs`, `src/lib/local-negotiation.ts`, `src/components/negotiation-workbench.tsx` and `tests/local-negotiation.test.ts`. This checkout has ignored `.env.local` with LOCAL_AI=true and verified `.local-ai/` weights. Restart with `pnpm ai:start` and `pnpm dev` in separate terminals, verify with `pnpm ai:check`. Only the selected priority reaches local inference. Rehearse with Wi-Fi off before the competition.

External verification remains in `specs/012-channel-workspace/tasks.md`. T001–T004 passed locally. See `src/components/fluid-nav.tsx`, `src/app/globals.css` and `src/app/(app)/app/{inbox,settings}/page.tsx` for the workspace. Provider boundaries live in `src/lib/provider-events.ts`, `src/lib/channels.ts` and `src/app/api/webhooks/inbound/route.ts`. Tests in `tests/actions.integration.test.ts` use signed fixtures. Run T005 using the Supplier channels section of `docs/DEPLOYMENT_RUNBOOK.md` and `.env.example` once public HTTPS and approved accounts are available. No live sends performed. WaCRM and Resend receiving each bind one organization per deployment. No historical import, automatic attachment download or WhatsApp template dispatch.

Last updated: 2026-12-13. Spec `007-production-deployment-recovery` is implemented and locally verified. The remaining item is T013 in `specs/007-production-deployment-recovery/tasks.md`, which requires an approved host, TLS hostname, remote backup repository, and alert destination. Then collect seven days of backup freshness and complete an independent operator rehearsal using `docs/DEPLOYMENT_RUNBOOK.md`.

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

## Spec 011 delivery queues

`src/app/(app)/app/page.tsx` links to `src/app/(app)/app/orders/page.tsx` with view=expected, delayed or discrepancies. Recorded delays take precedence over current or future promises in `src/lib/queries.ts`. Inbox messages still require buyer review. CSV exports all orders. No migration required. `tests/actions.integration.test.ts` covers the date boundary, partial receipt and tenant isolation. All four pnpm checks passed on 2026-12-13. Verify the links and empty results in a browser during the next walkthrough. Hosted recovery T013 remains open.

## Demo login and navigation update

Use Try demo login on /login in development to create a new private workspace. Older demos keep their existing records. `src/app/actions/auth.ts` invokes `src/lib/demo-workspace.ts` only for the explicit demo path. `tests/actions.integration.test.ts` checks isolation, counts, reconciliation and production denial. `src/app/(app)/app/layout.tsx`, `src/components/nav.tsx`, `src/components/fluid-nav.tsx` and `src/app/globals.css` provide the bottom dock and mobile Menu. `src/app/layout.tsx` mounts `src/components/login-wave.tsx`. No schema changes. Hosted rehearsal T013 remains outstanding.

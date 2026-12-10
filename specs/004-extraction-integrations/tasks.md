# Tasks: Extraction and Integrations

**Input**: `specs/004-extraction-integrations/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/actions.md

## Phase 1: Schema, Migration & Validation

- [x] T001 Add webhook config columns on `organizations` and add `document_uploads`, `inbound_messages`, `outbound_messages`, and `notifications` tables and indexes in `src/lib/db/schema.ts`
- [x] T002 Generate SQLite migration (`drizzle/0003_*.sql`) via `pnpm exec drizzle-kit generate`
- [x] T003 [P] Add Zod schemas for webhook payloads, document extraction confirmation, outbound send, inbound confirmation, and webhook rotation in `src/lib/validation.ts`

## Phase 2: Pure Extraction, Optional LLM, Channel Adapters & Notifications

- [x] T004 Implement pure-Node PDF text extraction (`extractTextFromPdfBuffer`), invoice text parser (`parseInvoiceText`), and file validation/storage helpers in `src/lib/document-extract.ts`
- [x] T005 [P] Implement optional Gemini/OpenAI provider with strict Zod validation, walk-away secret leak guardrail, and graceful deterministic fallback in `src/lib/llm.ts`
- [x] T006 [P] Implement WhatsApp Business Cloud & Resend Email adapters, Meta HMAC signature check, and WhatsApp/email inbound normalizer in `src/lib/channels.ts`
- [x] T007 Implement transactional notification writers (`recordNotification`) and hook into negotiations, orders, and inbound webhooks in `src/lib/notifications.ts`, `src/app/actions/negotiations.ts`, and `src/app/actions/orders.ts`
- [x] T008 Update `src/lib/queries.ts` with `getInboxData`, `getUnreadNotificationCount`, `getOutboundMessagesForEntity`, and `getOrganizationIntegrations`
- [x] T009 [P] Add unit tests for PDF stream extraction, invoice parsing, LLM validation/guardrails, and inbound normalization in `tests/extraction-integrations.test.ts`

## Phase 3: Server Actions & Inbound Webhook

- [x] T010 Implement `src/app/actions/integrations.ts` (`extractDocumentForQuote`, `extractDocumentForInvoice`, `confirmInboundAsQuote`, `dismissInboundMessage`, `sendChannelMessage`, `retryOutboundMessage`, `markNotificationRead`, `markAllNotificationsRead`, `rotateWebhookConfig`)
- [x] T011 Implement idempotent `GET` & `POST` `/api/webhooks/inbound` route handler in `src/app/api/webhooks/inbound/route.ts`

## Phase 4: UI Integration

- [x] T012 [P] Add `Inbox` nav item with unread notification badge in `src/components/nav.tsx` and `src/app/(app)/app/layout.tsx`
- [x] T013 Implement `/app/inbox` page for notifications (mark read / mark all), inbound supplier messages (confirm into requirement quote or dismiss), and failed outbound retries in `src/app/(app)/app/inbox/page.tsx`
- [x] T014 [P] Add PDF/image file extraction upload into `src/components/quote-composer.tsx` and create `src/components/invoice-composer.tsx` for `src/app/(app)/app/orders/[id]/page.tsx`
- [x] T015 [P] Add channel send / retry controls (honestly gated on live env configuration) on `src/app/(app)/app/requirements/[id]/page.tsx`, `src/app/(app)/app/negotiations/[id]/page.tsx`, and add Integrations & Webhook config panel to `src/app/(app)/app/settings/page.tsx` and `.env.example`

## Phase 5: Integration Tests, Visual Pass & Documentation

- [x] T016 [P] Extend `tests/db.integration.test.ts` with Phase 4 migrations, tenant isolation, and idempotent `(org_id, channel, external_message_id)` constraints
- [x] T017 Extend `tests/actions.integration.test.ts` and `tests/extraction-integrations.test.ts` with PDF upload extraction -> quote confirmation, invoice upload extraction, approval/delay/discrepancy notifications, and duplicate webhook idempotency tests
- [x] T018 Run `pnpm typecheck && pnpm test && pnpm lint && pnpm build`, verify `/app/inbox` & upload composers in headless Firefox, and update `specs/004-extraction-integrations/tasks.md`, `docs/PROGRESS.md`, `docs/ROADMAP.md`, `docs/HANDOFF.md`, and `docs/CONTINUE_PROMPT.md`

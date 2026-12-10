# Implementation Plan: Extraction and Integrations

**Branch**: `004-extraction-integrations` | **Date**: 2026-12-05 | **Spec**: `specs/004-extraction-integrations/spec.md`

## Summary

Implement Phase 4 (Extraction and Integrations): pure-Node PDF text extraction + multimodal document upload staging with human confirmation on quotes and invoices, optional Gemini/OpenAI extraction and drafting strictly behind deterministic Zod/paise validation and walk-away secret checks, real WhatsApp Business Cloud and Email adapters with recoverable outbound logging and an idempotent `/api/webhooks/inbound` handler, and persisted in-app notifications for approvals, delays, discrepancies, and inbound messages.

## Technical Context

**Language/Version**: TypeScript 5.9, Node.js 24 (zero new npm dependencies added; uses built-in `node:zlib`, `node:crypto`, `fetch`)

**Storage**: SQLite (`drizzle/0003_*.sql`) + local upload directory (`UPLOAD_DIR` or `./data/uploads`)

**Testing**: Vitest (unit tests for PDF parser, invoice text parser, LLM schema/guardrails, webhook payload normalization + integration tests for idempotent webhooks, document extraction, notifications, and cross-org isolation)

## Constitution Check

- Production honesty: No fake OCR on images without an API key; no fake "Sent!" buttons when channel credentials are absent. **PASS**
- Deterministic money/policy: LLM outputs only populate draft strings/fields validated by Zod & `parseRupeesToPaise`; totals computed by `computeLandedCost` & `computeInvoiceTotal`. **PASS**
- Tenant isolation/security: Webhook tokens and `org_id` isolate uploads, messages, and notifications; `viewer` blocked from mutations; `owner` required to rotate webhook secrets. **PASS**
- Smallest complete change: Single `src/lib/document-extract.ts`, `src/lib/llm.ts`, `src/lib/channels.ts`, `src/lib/notifications.ts`, one webhook route `/api/webhooks/inbound`, one `/app/inbox` page, and targeted integration hooks into existing quote/invoice composers and settings. **PASS**

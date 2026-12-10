# Research: Extraction and Integrations

## Decision: pure-Node PDF extraction + optional multimodal LLM behind Zod

**Choice**: Extract PDF text streams (`FlateDecode` via `node:zlib` + PDF literal/UTF-16 string parsing) locally without external binaries or packages, then parse with `parseQuote` / `parseInvoiceText`. When `GEMINI_API_KEY` or `OPENAI_API_KEY` is present, support multimodal extraction for images and scanned PDFs, validating every returned field with Zod and `parseRupeesToPaise` before presenting for human confirmation.

**Rationale**: Works 100% offline/zero-dependency for digital PDFs, honors Ponytail ("use the standard library"), avoids untrusted binary installs, and keeps LLM outputs strictly advisory beneath deterministic paise validation (Constitution II & PRD §8.2).

**Rejected**: Adding heavyweight native OCR binaries or silently fabricating OCR text on images when unconfigured.

## Decision: idempotent inbound webhook + org-scoped token routing

**Choice**: Expose `/api/webhooks/inbound` supporting `GET` (WhatsApp verification) and `POST` (WhatsApp Cloud JSON & normalized Email JSON), authenticated via org-specific `inboundWebhookToken` (or `WHATSAPP_VERIFY_TOKEN`/`WHATSAPP_APP_SECRET` + `whatsappPhoneId` lookup) and deduplicated by `uniqueIndex(orgId, channel, externalMessageId)`.

**Rationale**: Satisfies PRD §12 ("Duplicate supplier responses should be handled safely") and ensures multi-tenant isolation at the HTTP webhook boundary.

**Rejected**: Single global webhook secret without per-org tenant mapping.

## Decision: honest outbound adapter gating & recoverable message log

**Choice**: Store every outbound attempt in `outbound_messages` (`sent` vs `failed` with error message and retry action) and show live send actions only when server environment credentials exist (`WHATSAPP_ACCESS_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID`, or `RESEND_API_KEY` + `EMAIL_FROM`).

**Rationale**: Constitution I prohibits fake "Sent!" buttons when unconfigured, and PRD §12 requires failed attempts to be recoverable.

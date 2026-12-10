# Contracts: Extraction, Channels & Notifications

## HTTP Webhook (`src/app/api/webhooks/inbound/route.ts`)

- `GET /api/webhooks/inbound`: WhatsApp Cloud API challenge verification (`hub.mode === "subscribe"` and `hub.verify_token === process.env.WHATSAPP_VERIFY_TOKEN` -> returns `hub.challenge` plain text; else 403).
- `POST /api/webhooks/inbound`:
  - Supports WhatsApp Business Cloud webhook (`entry[].changes[].value`) and normalized email/message webhook (`{ channel, externalMessageId, from, subject, text, attachment? }`).
  - Authenticates tenant via `x-webhook-token` / `?token=` matching `organizations.inbound_webhook_token` OR Meta `whatsapp_phone_id` (+ optional `X-Hub-Signature-256` verification when `WHATSAPP_APP_SECRET` is configured).
  - Returns `401` on invalid auth, `400` on invalid payload, `200 { ok: true, processed, duplicates }` on success.

## Server Actions (`src/app/actions/integrations.ts`)

| Action | Role | Behavior |
|---|---|---|
| `extractDocumentForQuote` | owner/buyer | Accepts `FormData` file + `requirementId` (+ optional `supplierId`). Extracts via PDF/LLM, saves `document_uploads`, returns extracted fields + documentId inside `ActionState`. |
| `extractDocumentForInvoice` | owner/buyer | Accepts `FormData` file + `poId`. Extracts invoice fields via PDF/LLM, saves `document_uploads`, returns extracted fields + documentId inside `ActionState`. |
| `confirmInboundAsQuote` | owner/buyer | Links an `inbound_messages` row to a `requirementId` and `supplierId`, validates quote fields, creates `quotes` row, marks inbound message & document `confirmed`, writes audit. |
| `dismissInboundMessage` | owner/buyer | Marks `inbound_messages` row `dismissed`, writes audit. |
| `sendChannelMessage` | owner/buyer | Dispatches configured WhatsApp/Email adapter for an outreach or negotiation message, logs `outbound_messages` (`sent` or `failed`), updates outreach `sent_at` on success, writes audit. |
| `retryOutboundMessage` | owner/buyer | Retries a `failed` `outbound_messages` row through the channel adapter. |
| `markNotificationRead` / `markAllNotificationsRead` | owner/buyer | Sets `read_at` scoped by `org_id`. |
| `rotateWebhookConfig` | owner | Generates/rotates `inbound_webhook_token` and saves optional `whatsapp_phone_id` and `inbound_email` on `organizations`, writes audit. |

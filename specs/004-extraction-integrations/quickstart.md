# Quickstart & Validation Guide: Extraction and Integrations

## Optional Environment Variables

- `GEMINI_API_KEY` (optional) / `GEMINI_MODEL` (default `gemini-2.5-flash`)
- `OPENAI_API_KEY` (optional) / `OPENAI_MODEL` (default `gpt-4o-mini`)
- `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` (optional)
- `RESEND_API_KEY`, `EMAIL_FROM` (optional)
- `UPLOAD_DIR` (optional, default `./data/uploads`)

## Automated Checks

```bash
pnpm typecheck
pnpm test
pnpm lint
pnpm build
```

## Golden Path Manual / Browser Verification

1. **PDF Quotation Extraction**: Open a requirement -> `Add a quote` -> upload a PDF quote -> confirm extracted unit price, GST, freight, and payment terms pre-fill cleanly -> save quote.
2. **PDF Invoice Extraction**: Open a PO -> `Record supplier invoice` -> upload an invoice PDF -> confirm extracted invoice fields -> save invoice.
3. **Webhook & Idempotency**: In `/app/settings`, generate an inbound webhook token. `POST /api/webhooks/inbound` with a sample supplier reply twice using the same `externalMessageId` -> verify first creates an inbox entry + notification and second returns `duplicates: 1` without duplicating records.
4. **Inbox Review & Alerts**: Open `/app/inbox`, view unread approval/delay/discrepancy/inbound alerts, mark read, and confirm a staged inbound quote into a real requirement quote.

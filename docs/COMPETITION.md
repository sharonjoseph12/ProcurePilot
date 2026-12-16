# ProcurePilot competition rehearsal

## Laptop setup

Use the same Linux x86_64 laptop for Next.js, SQLite and the local model. Run `pnpm ai:setup` once with internet access on a fresh checkout. It downloads and verifies [llama.cpp](https://github.com/ggml-org/llama.cpp/releases/tag/b13171) and [Qwen2.5 1.5B Instruct Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF) under ignored `.local-ai/`. Keep these files outside backups and Git.

1. Set `LOCAL_AI=true` in `.env.local`. This disables Gemini and OpenAI extraction and drafting, including when their keys exist.
2. Run `pnpm ai:start` in one terminal. Keep it running. llama.cpp listens on 127.0.0.1:18089 in offline mode. Use a trusted laptop since the local endpoint has no authentication.
3. Run `pnpm ai:check` in another terminal. Each priority must print a question. A fallback exits with a failure code. Then run `pnpm dev` and open http://127.0.0.1:3000.
4. Disconnect Wi-Fi and repeat the model check. Open Negotiations, choose an active negotiation and load a scenario within the limit. In the buyer counteroffer form choose a priority and click **Draft with local AI**. Confirm the status reports a local draft. If a fallback appears, check the model terminal and rerun the check.

The model runs on the machine hosting Next.js. A phone visiting a remote deployment uses that server. The model receives only a fixed instruction for price, freight, credit or delivery. It writes a single question. Rules calculate costs, suggest scenarios and apply approval limits. The buyer reviews, records and separately authorizes sending. The local model does not interpret scanned images or browse the market.

## A 90-second pitch

- **First 20 seconds.** Turn off Wi-Fi. Show a supplier quote pasted from a message or a text PDF. Verify the extracted terms. Explain that WhatsApp and Resend intake need connectivity and configured accounts. Use an existing workspace for the offline portion.
- **Next 30 seconds.** Have a judge lower the unit price and increase freight. Show the break-even warning. For example, with 100 units, no GST and no original extras, ₹100 per unit costs ₹10,000. ₹98 per unit plus ₹300 freight costs ₹10,100. The apparent ₹200 discount costs ₹100 more.
- **Next 25 seconds.** Ask the judge to choose a concession. Load an offer inside the walk-away limit and draft the question locally. Show the buyer-controlled terms and the private limit separately. Never send to a real supplier during rehearsal.
- **Last 15 seconds.** Show the order, receipt and invoice review. Describe savings as projected until the original and actual costs for comparable quantities are verified.

## Positioning and next experiments

[Sauda](https://getsauda.com/) advertises WhatsApp sourcing and negotiation. [Fairmarkit](https://docs.fairmarkit.com/buyers/request-for-quote-rfq/ai-negotiations-beta) documents automated supplier negotiation. Demonstrate privacy, transparent total cost and buyer control in one continuous transaction. Avoid claims that competitors lack these features.

Next, test supplier voice transcription accuracy and add source highlighting. For the pilot, report the number of quotes, correction rate, time to a reviewed offer, and realized savings separately from estimates.

## Five features to show

- **Voice.** On this laptop Whisper is already installed. For a fresh Linux checkout install FFmpeg, CMake, a C++ toolchain, curl and sha256sum, then run `pnpm voice:setup` while online. It verifies the pinned source and multilingual model and builds whisper-cli. No voice daemon is needed. Keep LOCAL_AI=true. Under Requirements open a requirement that accepts quotes, then Supplier voice note. Choose a saved recording under 90 seconds and 6 MB. Select English, Malayalam, Hindi, Tamil or automatic detection. Use Transcribe for the original or Translate to English for field extraction. Review speech recognition, especially currencies, GST and dates, then apply and choose the supplier. The server processes audio in memory. No background WhatsApp media download runs.
- **Negotiation rehearsal.** Open an active negotiation and choose Rehearse with AI on a scenario. Qwen gets a concession category and a qualitative history signal from prior agreements. It asks a hypothetical question. It cannot send or write a round. The history scenario appears when at least two agreements support a positive concession that would improve the current price. It replays the supplier-wide average reduction against the original landed quote, holding current fees constant. It does not estimate acceptance. Reply language selects English model-assisted questions or fixed Malayalam, Hindi or Tamil wording. Check custom terms, which stay verbatim.
- **Supplier memory.** On the supplier page expand a product. Compare earliest and latest landed unit prices within the same product key, specification, unit and quantity. Use the linked source, quality, delivery and negotiation history for context. One observation does not establish a trend.
- **Savings.** On the order page print the internal savings receipt separately. Projected savings equal the linked original quote less the order total. Verified savings subtract the recorded invoice total instead. Completion, full receipt, inspection, acceptance, billed quantities and cost reconciliation are required. An approved resolution can explain a variance. This is a comparison of workspace records, not a payment audit.
- **Privacy.** In Settings → AI & privacy review the configured cloud mode, installed voice model and current local service status. Test local drafting measures the full request round trip. The rehearsal does not require a real supplier or a live channel.

## Data intake for a competition laptop

An offline laptop can use stored SQLite history, manual quotes, pasted chat or email text, text PDFs and saved voice files. For incoming WhatsApp or email events use the Supplier channels section of [the deployment runbook](DEPLOYMENT_RUNBOOK.md). Public providers cannot reach localhost. A hosted instance has its own database and models. No automatic sync connects two deployments.

For existing purchasing tools, an authenticated relay can post to `/api/webhooks/inbound` with the workspace token in `x-webhook-token` and JSON fields `channel` (email or whatsapp), `externalMessageId`, `from`, `subject` and `text`. Use a stable unique message ID, preserve the original sender and keep the token server-side. Only relay authorized supplier correspondence. This interface stages messages for review. Spreadsheet import is available through Inbox → Import. Personal mailbox browsing and bulk chat synchronization remain outside the app.

## Historical prices, chats and scans

1. Open Inbox → Import. Download the header-only CSV template or use a workbook with Date, Product, Supplier, Unit and Price on its first sheet. Use YYYY-MM-DD and a positive landed INR unit price with up to two decimals. Up to 500 rows and 2 MB. Confirm the preview only after review. Duplicate product key, unit, supplier, day and price combinations are skipped within the workspace. Imported prices inform benchmarks for the same normalized product and unit. They never count as purchase orders or verified savings.
2. Open a requirement that accepts quotes. In the quote composer select WhatsApp. Export a chat without media and choose the unzipped TXT file (up to 5 MB). Choose a sender and search for a message. Only the chosen text enters the form. Select the supplier, verify prices and save. Other conversations remain in the browser.
3. Under Document, upload a clear English quote image or a scanned PDF. For invoices use the invoice upload on an order. Local OCR reads English print and the first page of scanned PDFs. Check all numbers manually.
4. Use Overview to compare issued order values and on-time receipts for up to three recent suppliers. Select a supplier bar for its record. Requirement, negotiation and order detail charts distinguish quoted costs, simulated offers and billed amounts.

### Inspect a benchmark

Open a requirement and expand View price sources under Price memory. Each row shows the supplier, date, source and landed unit price. An issued order replaces its original quote. Matching compares normalized product names and units. Check lot size and specifications before using a price. Two or more distinct Indian calendar days enable the daily median chart. Use the arrows to move between observed days. The displayed change compares the first and latest daily median. There is no estimate for a day without records.

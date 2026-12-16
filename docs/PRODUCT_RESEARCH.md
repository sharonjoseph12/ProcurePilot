# ProcurePilot product and engineering review

14 December 2026 · Decision memo for the next pilot

**Start with repeat purchases where a buyer already knows the suppliers.** A textile buyer choosing between mills can show exactly what changed between the message, landed quote, negotiated terms, receipt and invoice. This is a concrete way to test whether the software prevents an expensive mistake and reduces review time. The existing product already captures most of that chain.

The initial segment is a hypothesis. This review combines public product documentation, a code review against PRD §§6.8 and 15.4–15.5, local regression tests and a rendered comparison. There were no buyer interviews, paid competitor trials or live supplier transactions. Vendor descriptions establish advertised capabilities only.

## What the market already offers

| Evidence | Implication for ProcurePilot |
| --- | --- |
| [Sauda](https://getsauda.com/) promotes WhatsApp sourcing and introductions for Indian MSMEs. | A chat channel alone is a weak pitch. Show why one offer wins after taxes, delivery and freight. |
| [ERPNext supplier quotations](https://docs.frappe.io/erpnext/supplier-quotation) connect quotes to requests and record validity. | Retain source references through revisions. Test an export into the buyer’s actual accounting workflow before building another ledger. |
| [Precoro’s RFP process](https://help.precoro.com/how-to-create-a-request-for-proposal) supports collecting supplier proposals in a structured workflow. | Test the time saved when a supplier can continue replying through their existing channel. Measure the buyer’s corrections too. |
| [Fairmarkit negotiations](https://docs.fairmarkit.com/buyers/request-for-quote-rfq/ai-negotiations-beta) distinguish negotiation rounds. [Supplier response fields](https://docs.fairmarkit.com/suppliers/suppliers/request-for-quote-rfq/respond-to-a-request-for-quote-event/available-fields) include pricing validity. | Make the speaker, round and expiry explicit. Keep a buyer draft distinct from a supplier commitment. |
| [Oracle negotiation scoring](https://docs.oracle.com/en/cloud/saas/procurement/26d/oaprc/negotiation-requirement-responses-scoring.html) and [SAP award scenarios](https://help.sap.com/docs/strategic-sourcing/event-management-guide/about-awarding-events) support structured choices beyond price. | Separate hard conditions from preferences. Let the buyer see the exact premium for speed. Defer split awards until capacity data is available. |

[ICRIER’s 2025 MSME survey, methodology](https://icrier.org/pdf/Annual-Survey-MSMEs_India_2025.pdf#page=20) covers 2,365 Udyam-registered manufacturing firms with purposive sampling by e-commerce participation. Recruit buyers with different levels of digitisation. The study cannot establish demand, channel preference or willingness to pay for this product.

The [World Bank’s rated criteria guidance](https://www.worldbank.org/ext/en/what-we-do/project-procurement/rated-criteria) illustrates why quality and risk can matter beside cost. Its public procurement context differs from private MSME purchases. Treat the current balanced weights as a product assumption to test.

## What changed in this review

The requirement page used the latest negotiated numbers even when the buyer had just proposed them. The approval action could use those same figures. A cheap proposal could therefore appear to beat a genuine supplier offer.

- The comparison and the agreement action now apply the same checks. Closed negotiations, buyer proposals, notes, expired quotes and excessive minimums stay outside the ranking. A supplier response is still a human-entered record. It does not authenticate the supplier.
- A stated validity date includes that Indian calendar day. A replacement quote is required after expiry because the current round schema has no renewal date. If approval is pending, first withdraw or return it to active to release the requirement. A missing date remains unknown. A blank revised minimum falls back to the original quote.
- Rank by whole-order landed paise. Show the cost premium and any stated speed difference. Keep an initial quote table for review. A preferred supplier still passes through existing thresholds and owner controls.
- The app still permits multiple quotes per supplier. An older version may be valid, superseded or a separate option. Add explicit revision links before inferring that the newest message cancels an older offer.

## Next investments in order

Effort is relative for this repository. Each row has a decision test. The targets below are proposals for a pilot.

| Priority and effort | Change | Why and how to decide |
| --- | --- | --- |
| P0 · medium | Attach a source message or document and a validity date to a supplier revision. Capture who confirmed each correction and preserve the previous value. | A reviewer should be able to find the winning amount in its source in under 30 seconds. Test forwarded threads, duplicates, withdrawals and two concurrent reviewers. |
| P0 · medium | Give approval a versioned snapshot of supplier, quantity, unit, tax basis, charges and expiry. Compare that version inside the database transaction. | A stale browser tab must never approve changed terms. Test two sessions, duplicate submits, midnight expiry and organization isolation. |
| P1 · small | Show the promised date beside the required date. Mark unknown transit time and distinguish dispatch from arrival. | A fast quote can still miss a deadline. Validate calendar versus business days with buyers before enforcing a cutoff. |
| P1 · medium | Group price history by grade, specification, unit, lot size, destination and comparable tax basis. Show sample count and age. | Avoid advice based on a different material or pack. Measure false comparisons on buyer-labelled pairs. Suppress guidance when evidence is sparse. |
| P1 · medium | Compare invoice amount per accepted unit with the like-for-like baseline. Keep shortages, replacements and open credits visible. | A discount can disappear after rejection or extra freight. Reconcile in integer paise, handle zero accepted units explicitly and keep payment evidence separate. |
| P2 · large | Consider splitting orders across suppliers only after collecting capacity, minimums, freight tiers and buyer approval rules. | First count actual lost orders caused by capacity. Only invest if this recurs across pilot firms. |

## Channel and model reliability

1. Keep pasted messages, reviewed WhatsApp exports, spreadsheet history, scanned documents and local voice input usable independently. Mark channel, sender, original time, attachment and any missing terms. Never silently infer that freight is free or GST included.
2. Verify inbound WhatsApp and email with a consented test account and HTTPS. Check invalid signatures, event replay, delayed replies, attachment failures, unknown senders and conflicting matches. Require exactly one reviewed quote for a duplicated event. Show the last successful receipt and actionable failure state. Confirm provider terms and pricing before describing a connection as free.
3. Keep local AI limited to suggestions. Document the actual model input, provide a local readiness check and preserve deterministic calculations when inference fails. External messaging still needs connectivity. Treat text inside an attachment as untrusted data. Keep the model away from approvals, sending and database writes. See [OWASP guidance](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html) and [NIST’s generative AI risk profile](https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.600-1.pdf).
4. Test keyboard navigation, visible focus, reduced motion, zoom, 320px reflow and screen-reader announcements when priority changes. Keep exact numbers adjacent to graphs. Use [WCAG 2.2](https://www.w3.org/TR/wcag/) for acceptance criteria. Screenshots alone do not establish conformance.

## A measurable 90-day plan

**Days 1–30** · Recruit five firms with repeat purchases and at least two suppliers. Observe the last three completed buys per firm with permission. Ask buyers to reconstruct the winning price, show a disputed cost, identify the source of a changed term and demonstrate their accounting handoff. Record active minutes, corrections and missing evidence. Use redacted data and agree retention and deletion dates. Build the two P0 checks first.

**Days 31–60** · Run a paired replay under PRD §15.4. Give one reviewer the original quote and requirements. Give a second reviewer the same inputs plus ProcurePilot history and negotiation guidance. Alternate assignment across reviewers. Freeze history at the original decision time and hold back later invoices and outcomes. Have an independent buyer adjudicate disagreements blind to the method. Record differences in review time, unsupported claims, incorrect awards and terms missed. Replay cannot establish what a supplier would have accepted.

**Days 61–90** · Pilot in shadow mode before relying on recommendations. Review every mismatch. Test local drafting with networking disabled and separate real recordings for English, Hindi, Tamil and Malayalam. Report sample counts, median and slowest response times by device and language. Confirm willingness to pay by asking firms to continue at a stated price after measuring their time and cost savings.

| Pilot metric | Measurement and proposed go/no-go rule |
| --- | --- |
| Decision safety | Count approvals of unconfirmed, expired, superseded or incompatible terms. Stop on the first occurrence. Preserve the source and reproduce before resuming. |
| Buyer effort | Compare median active minutes per paired case and show the distribution. Seek at least 25% less time without higher correction rates. |
| Extraction quality | Count exact matches separately for currency, units, quantity, tax basis, freight, minimum and validity. Report unknowns separately. Require human confirmation of critical fields. |
| Economic outcome | Compare like quantities and terms against a baseline fixed before negotiation. Separate proposed, agreed, received, invoiced and paid amounts. Report all losses and unresolved orders alongside gains. |
| Adoption | Seek at least three of the five firms voluntarily using the product for a second real purchase. Interview firms that stop. Small samples guide the next experiment. |

## Competition walkthrough

Open a real, permissioned quote with a freight charge. Show the price difference after freight. Record a buyer counteroffer and demonstrate why it cannot win. Record the actual supplier response. Switch between cost and speed and read the exact premium. Show the original evidence, then a reconciled completed purchase. Finally disconnect networking and demonstrate what drafting can do locally. State which messages were imported and which arrived live.

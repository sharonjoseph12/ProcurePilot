# PRD Coverage Review

This review maps the MVP list in PRD §14 to working entry points and records the external work that remains. An application path and a live provider check are different acceptance checks.

| PRD area | Working entry points | Open scope or verification |
| --- | --- | --- |
| §6.1 Requirements | New requirement, review extracted fields, edit, and status history | Pilot usability evidence |
| §6.2 Supplier sourcing | Directory, workspace search, issued-order evidence, outreach status and follow-ups | Public discovery needs an approved source. Availability, MOQ, and specification fit can be confirmed through outreach and quotes. |
| §6.3–§6.4 Quotation and price memory | Structured or pasted quotes, staged PDF/image/message extracts, landed-cost comparison and historical benchmarks | Live LLM and external channel credentials are required for provider verification. |
| §6.5–§6.8 Negotiation and supplier comparison | Strategy, scenarios, buyer-approved offers, outcome history and supplier evidence | A representative pilot is needed to measure actual savings. |
| §6.9 Purchase orders | Approved agreements, PO issue and approval, print, and CSV export | Live delivery of exports is an operator workflow. |
| §6.10–§6.11 Delivery and reconciliation | Expected and delayed orders, Inbox links for clear supplier delay notices with a matching PO, partial receipts, inspections, invoices, delay suggestions and discrepancy resolution | Ambiguous or unreferenced notices stay in Inbox for review. Buyers confirm changes to the PO. |
| §6.12 Supplier memory | Historical quotes and outcomes on supplier detail, dated observed delivery summaries on Overview | Broader predictive models remain outside MVP scope. |
| §11–§13 Workspace and approval controls | Overview, requirements, negotiation workspace, supplier history, order and reconciliation pages, and role-checked approval and audit flows | Complete hosted verification in spec 007. The PostgreSQL runtime cutover and OIDC sign-in flow remain open. |

Production use requires the host, HTTPS origin, off-host restic repository, alert destination and independent rehearsal in spec 007. Financial gains and usability targets in the PRD require pilot observations.

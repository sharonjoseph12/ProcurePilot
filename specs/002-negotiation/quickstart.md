# Quickstart: Negotiation Intelligence

**Feature**: `specs/002-negotiation`

## Prerequisites

```bash
pnpm install
pnpm db:migrate
pnpm dev
```

## Golden path

1. Register an organization and add a supplier.
2. Create a requirement with a target unit price and a maximum unit price.
3. Add a quote from the supplier you want to negotiate with.
4. On the requirement page, select **Negotiate** on that quote.
5. Confirm the strategy shows:
   - the target you entered,
   - the walk-away you entered,
   - an opening offer at or below the quote and at or below the target,
   - the rule and evidence behind the opening offer.
6. Record a supplier revised offer and a buyer counteroffer; confirm each lands in the round
   ledger with recomputed landed cost and change versus the initial quote.
7. Try a buyer counteroffer above the walk-away; confirm it is rejected with a field error.
8. Record a supplier ask above the walk-away; confirm it is kept for the trail but the approval
   panel blocks it.
9. Submit the agreement. Below the organization threshold, a buyer or owner completes it and the
   requirement becomes approved.
10. Set the organization threshold at or below the final total; confirm a buyer's submission moves
    to pending approval and only the owner can complete it.

## Evidence checks

- With fewer than three product observations and no buyer target, the target says insufficient
  evidence.
- With fewer than two completed negotiations for the supplier, the concession pattern says
  insufficient evidence.
- The simulator never shows probabilities; with history it shows sample size and date range.

## Verification

```bash
pnpm typecheck && pnpm test && pnpm lint && pnpm build
```

## What is not in this phase

- Automatic message sending or supplier chat.
- LLM-generated prices, terms, or probabilities.
- Purchase orders, deliveries, and invoices (Phase 3).

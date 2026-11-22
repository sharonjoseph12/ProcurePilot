# Quickstart: Procurement Core

## Requirements

- Node.js 24+
- pnpm 10+

## Setup

```bash
pnpm install
cp .env.example .env.local      # optional; defaults work locally
pnpm db:migrate                 # creates ./data/procurepilot.db
pnpm dev                        # http://localhost:3000
```

Environment:

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_PATH` | `./data/procurepilot.db` | SQLite file |
| `SESSION_COOKIE_SECURE` | unset | set to `true` behind HTTPS |

## Golden path

1. Open `/register` and create an organization.
2. Add a supplier at `/app/suppliers/new`.
3. Create a requirement at `/app/requirements/new`. Paste:
   `I need 2,000 cotton T-shirts, 180 GSM, round neck, delivery within 15 days. Target ₹280 per piece.`
4. Press **Extract details**, review the fields, and save.
5. On the requirement page, add a quote: ₹4,900 with ₹300 freight and 5% GST.
6. Add a second quote from another supplier: ₹5,100 including freight and GST.
7. Confirm the comparison ranks by landed unit cost and shows the tax breakdown.
8. Draft outreach, mark it sent, then responded.
9. Open the supplier profile and confirm the response rate and "delivery not yet measured" state.
10. Revisit the requirement after three quotes to see the benchmark with confidence and evidence.

## Verification

```bash
pnpm typecheck
pnpm test
pnpm lint
pnpm build
```

## Reset local data

```bash
rm -rf data
pnpm db:migrate
```

No demo records are created. Empty states are intentional.

# Server Action Contracts: Procurement Core

All actions are Next.js server actions. Every action:

1. Resolves the session and organization; unauthenticated callers are redirected to `/login`.
2. Rejects viewers for mutations with `{ ok: false, error: "You do not have permission..." }`.
3. Parses `FormData` with Zod; the first issue becomes a human-readable error.
4. Re-verifies that referenced entities belong to the organization.
5. Writes inside a transaction, appends one audit row, and revalidates affected paths.
6. Returns `ActionState` on validation failure; redirects on success.

```ts
type ActionState = { ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string> };
```

## Auth

| Action | Input | Success |
|---|---|---|
| `register` | orgName, name, email, password, confirmPassword | create org + owner, session cookie, `/app` |
| `login` | email, password | session cookie, `/app`; generic failure message |
| `logout` | — | delete session, `/` |

## Requirements

| Action | Input | Success |
|---|---|---|
| `createRequirement` | title, rawText, productName, specs, quantity, unit, targetUnitPrice, maxUnitPrice, deliveryBy, deliveryLocation, qualityNotes | create `sourcing`, audit, detail page |
| `updateRequirement` | id + same fields | update, audit, detail page |
| `setRequirementStatus` | id, status | transition, audit, detail page |

## Suppliers

| Action | Input | Success |
|---|---|---|
| `createSupplier` | name, contactName, phone, email, city, state, categories, gstin, verification, notes | create, audit, detail |
| `updateSupplier` | id + fields | update, audit, detail |

## Quotes

| Action | Input | Success |
|---|---|---|
| `createQuote` | requirementId, supplierId, rawText, unitPrice, gstRate, gstIncluded, transport, packaging, other, deliveryDays, paymentTerms, moq, validity, specsNote | compute, create, audit, requirement detail |

## Outreach

| Action | Input | Success |
|---|---|---|
| `draftOutreach` | requirementId, supplierId, channel | upsert draft message, audit |
| `updateOutreach` | id, status, message | status timestamps, audit |

## Organization

| Action | Input | Success |
|---|---|---|
| `updateOrganization` | name, industry, city, state, gstin, approvalThreshold | update, audit |
| `changePassword` | currentPassword, newPassword | verify, rehash, audit |

## Error codes

- `UNAUTHENTICATED` → redirect `/login`.
- `FORBIDDEN` → message, no mutation.
- `NOT_FOUND` → 404 page for pages; message for actions.
- `VALIDATION` → field-level message from Zod.
- `CONFLICT` → duplicate supplier name or outreach pair.

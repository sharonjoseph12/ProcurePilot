# Action Contracts: Negotiation Intelligence

**Feature**: `specs/002-negotiation`
**Date**: 2026-12-05

All actions live in `src/app/actions/negotiations.ts`, return `ActionState`
(`{ ok, error, fieldErrors }`), and `redirect()` on success. Every mutation runs in a transaction
and writes exactly one audit row. Viewer role is denied. Every lookup filters `org_id`.

## `startNegotiation`

Form fields: `quoteId` (required), `targetUnitPrice`, `maxUnitPrice`, `openingUnitPrice` (optional
rupee overrides).

1. Reject viewer; load the quote, requirement, benchmark, supplier pattern, and metrics by `org_id`.
2. Recompute the deterministic strategy; use submitted overrides where present.
3. Reject `target > walk-away`.
4. Insert `negotiations` with status `active`, snapshotted bounds, opening, and current offer from
   the quote; move a `sourcing`/`quoted` requirement to `negotiating`.
5. Audit `negotiation.start`; redirect to `/app/negotiations/[id]`.

An existing negotiation for the same quote redirects to it instead of creating a second one.

## `updateNegotiationStrategy`

Form fields: `negotiationId`, `targetUnitPrice`, `maxUnitPrice` (optional), `openingUnitPrice`.

1. Reject viewer; require org ownership and reject an `agreed` negotiation.
2. Reject `target > walk-away`.
3. Update the bounds and audit `negotiation.strategy`; redirect back.

## `recordNegotiationRound`

Form fields: `negotiationId`, `actor` (`buyer`/`supplier`), `kind`
(`counteroffer`/`supplier_offer`/`note`), `unitPrice`, `transport`, `packaging`, `other`,
`deliveryDays`, `paymentTerms`, `creditDays`, `moq`, `qualityTerms`, `message`, `rationale`.

1. Reject viewer; require an `active` negotiation and an open requirement.
2. Compute landed cost from stored GST treatment and current quantity.
3. A buyer counteroffer above the snapshotted walk-away is rejected before insert with a field
   error. Supplier asks above walk-away are recorded so the trail is complete; approval policy
   still blocks them.
4. Insert the next sequential `negotiation_rounds` row, update the current-offer snapshot and
   `round_count`, and audit `negotiation.round`; redirect back.

## `submitAgreement`

Form fields: `negotiationId` or `quoteId`, `overrideReason`, `outcomeNote`.

1. Reject viewer; load the negotiation (or the quote's negotiation) and requirement by `org_id`.
2. Reject an already approved/closed/cancelled requirement and an already `agreed` negotiation.
3. Reject when another supplier's negotiation for the requirement is `agreed` or
   `pending_approval`.
4. Evaluate `evaluatePolicy` against the current landed total/unit, snapshotted walk-away, and the
   organization threshold:
   - above walk-away: buyer blocked; owner requires `overrideReason`.
   - total at or above threshold: buyer produces `pending_approval`; owner approves.
   - otherwise: `agreed`.
5. On `agreed`, set `approved_by`/`approved_at` and atomically set the requirement to `approved`.
6. Audit `negotiation.submit_approval` or `negotiation.approve`; redirect back.

Approving directly from a quote creates the negotiation record first, using the same strategy
snapshot, so every approved agreement has a trail.

## `returnNegotiationToActive`

Form field: `negotiationId`, optional `outcomeNote`.

Rejects viewer and `agreed` negotiations. Clears submission/approval fields, sets status `active`,
audits `negotiation.reopen`, and redirects back. Used to correct a rejected or walked-away record.

## `closeNegotiation`

Form fields: `negotiationId`, `status` (`walked_away`/`rejected`), optional `outcomeNote`.

Rejects viewer and `agreed` negotiations. Rejecting a `pending_approval` requires an owner. Sets the
status and note, audits `negotiation.close`, and redirects back.

## Audit actions

`negotiation.start`, `negotiation.strategy`, `negotiation.round`,
`negotiation.submit_approval`, `negotiation.approve`, `negotiation.reopen`, `negotiation.close`.
Detail JSON carries the amounts, bounds, actor/kind, and policy reason needed to reconstruct the
decision.

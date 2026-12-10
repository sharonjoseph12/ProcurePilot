# Server Action Contracts: Purchase Lifecycle and Memory

All actions follow the security and transaction contract:
1. `requireUser()` -> redirect `/login` if unauthenticated.
2. Reject `viewer` role with `ActionState` error.
3. Validate `FormData` with Zod (`parseForm`).
4. Re-verify `org_id` ownership on all entities.
5. Execute inside `db.transaction()` with an `audit_log` row, revalidate affected paths, and redirect (or return `ActionState` on validation/policy errors).

## Actions (`src/app/actions/orders.ts`)

| Action | Input | Behavior & Success |
|---|---|---|
| `createPurchaseOrder` | `negotiationId`, optional `promisedDeliveryDate`, `deliveryLocation`, `notes` | Requires `negotiation.status === 'agreed'`. Idempotent if PO already exists for `negotiationId`. Generates unique `PO-YYYY-NNNN` number, creates PO in `draft`, writes audit `po.create`, redirects `/app/orders/[id]`. |
| `updatePurchaseOrderDetails` | `poId`, `promisedDeliveryDate`, `deliveryLocation`, `notes` | Only while PO is `draft` or `awaiting_approval`. Updates schedule/notes, writes audit `po.update`, redirects `/app/orders/[id]`. |
| `advancePurchaseOrderStatus` | `poId`, `action` (`issue` \| `approve` \| `acknowledge` \| `complete` \| `cancel`) | Enforces `approvalThresholdPaise` (`buyer` issuing above threshold moves PO to `awaiting_approval`; `owner` approves to `sent`). `complete` requires >= 1 delivery and no `discrepancy_open` reconciliation (unless resolved). Transitions `requirements.status` to `closed` on `complete`. Writes audit `po.status`. |
| `recordDelivery` | `poId`, `receivedQuantity`, `actualDeliveryDate`, `delayReported`, `revisedDeliveryDate`, `notes` | Rejects `draft` or `cancelled` POs. Inserts `deliveries` row; auto-advances `sent`/`acknowledged` PO to `partially_delivered` if cumulative received > 0 and < ordered (and updates `promisedDeliveryDate` if `revisedDeliveryDate` provided); recomputes/persists `reconciliations`; writes audit `delivery.create`. |
| `recordInspection` | `poId`, `deliveryId`, `inspectedQuantity`, `acceptedQuantity`, `defectiveQuantity`, `defectNotes`, `inspectorName`, `inspectedAt` | Validates `accepted + defective <= inspected`. Inserts `inspections` row; recomputes/persists `reconciliations`; writes audit `inspection.create`. |
| `recordInvoice` | `poId`, `invoiceNumber`, `invoiceDate`, `invoicedQuantity`, `invoicedUnitPrice`, `invoicedTax`, `invoicedExtras`, `notes` | Rejects duplicate `(org_id, supplier_id, invoiceNumber)` and `draft`/`cancelled` POs. Computes `invoicedTotalPaise` in integer paise, inserts `invoices` row, recomputes/persists `reconciliations`, writes audit `invoice.create`. |
| `resolveReconciliation` | `poId`, `resolutionNote` | Marks `discrepancy_open` reconciliation as `resolved` with note/actor/timestamp inside transaction, writes audit `reconciliation.resolve`. |

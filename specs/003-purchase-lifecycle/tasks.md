# Tasks: Purchase Lifecycle and Memory

**Input**: `specs/003-purchase-lifecycle/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/actions.md

## Phase 1: Schema & Validation Foundation

- [x] T001 Define `purchase_orders`, `deliveries`, `inspections`, `invoices`, and `reconciliations` tables, status types, and unique/org indexes per `specs/003-purchase-lifecycle/data-model.md` in `src/lib/db/schema.ts`
- [x] T002 Generate SQLite migration (`drizzle/0002_workable_eternity.sql`) via `pnpm exec drizzle-kit generate`
- [x] T003 [P] Add PO and reconciliation status labels/transitions in `src/lib/status.ts` and Zod validation schemas (`createPurchaseOrderSchema`, `updatePurchaseOrderSchema`, `poActionSchema`, `deliverySchema`, `inspectionSchema`, `invoiceSchema`, `reconcileResolveSchema`) in `src/lib/validation.ts`

## Phase 2: Pure Domain Engine, Memory Queries & Unit Tests

- [x] T004 Implement pure purchase lifecycle & four-way reconciliation module (`reconcilePurchaseOrder`, `buildDelaySuggestions`, `computeVerifiedSupplierMetrics`, `formatPoNumber`) in `src/lib/purchase.ts`
- [x] T005 Update `evaluateSuppliersForRequirement` in `src/lib/negotiation.ts` to incorporate verified `onTimeDeliveryRate` and `defectRateBp` when present while keeping unmeasured suppliers neutral
- [x] T006 Update `src/lib/queries.ts` with `getPurchaseOrders`, `getPurchaseOrderDetail`, `getSupplierVerifiedMetrics`, `getSupplierPurchaseOrders`, PO-enriched `getBenchmarkObservations`, and PO/delay/discrepancy alerts in `getDashboard`
- [x] T007 [P] Add unit tests for four-way reconciliation (2000/1950/37/2000 PRD example, matched, over-received, uninspected), delay suggestions, and verified supplier metrics in `tests/purchase.test.ts`

## Phase 3: Server Actions

- [x] T008 Implement `createPurchaseOrder`, `updatePurchaseOrderDetails`, `advancePurchaseOrderStatus`, `recordDelivery`, `recordInspection`, `recordInvoice`, and `resolveReconciliation` with role/tenant checks, `approvalThresholdPaise` PO gate, duplicate invoice rejection, auto reconciliation persistence, and audit logging in `src/app/actions/orders.ts`

## Phase 4: UI & Memory Integration

- [x] T009 [P] Add `Orders` link in `src/components/nav.tsx` and `PoStatusBadge` / `ReconciliationStatusBadge` in `src/components/ui.tsx`
- [x] T010 Implement Purchase & Reconciliation list dashboard in `src/app/(app)/app/orders/page.tsx`
- [x] T011 Implement PO detail & four-way reconciliation workspace (PO terms, status actions, deliveries & delay recovery suggestions, inspections, invoices, discrepancy flags & resolution) in `src/app/(app)/app/orders/[id]/page.tsx`
- [x] T012 [P] Wire PO generation/link into `src/app/(app)/app/negotiations/[id]/page.tsx`, wire verified metrics & PO link into `src/app/(app)/app/requirements/[id]/page.tsx` and `src/components/supplier-evaluator.tsx`, update `src/app/(app)/app/suppliers/[id]/page.tsx` with verified delivery/quality metrics & PO history, and add PO/delay/discrepancy alerts to `src/app/(app)/app/page.tsx`

## Phase 5: Integration Tests, Visual Pass & Documentation

- [x] T013 [P] Extend `tests/db.integration.test.ts` for Phase 3 table migrations, tenant isolation, and unique PO/invoice constraints
- [x] T014 Extend `tests/actions.integration.test.ts` with full lifecycle flow: agreed negotiation → PO → approval gate → partial delivery + delay → inspection → duplicate invoice rejection → four-way reconciliation → resolve & complete → verified supplier metrics & benchmark memory update
- [x] T015 Run `pnpm typecheck && pnpm test && pnpm lint && pnpm build`, verify Orders/Reconciliation/Supplier Memory in headless Firefox, and update `specs/003-purchase-lifecycle/tasks.md`, `docs/PROGRESS.md`, `docs/ROADMAP.md`, `docs/HANDOFF.md`, and `docs/CONTINUE_PROMPT.md`

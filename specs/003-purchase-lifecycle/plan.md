# Implementation Plan: Purchase Lifecycle and Memory

**Branch**: `003-purchase-lifecycle` | **Date**: 2026-12-05 | **Spec**: `specs/003-purchase-lifecycle/spec.md`

**Input**: Feature specification from `/specs/003-purchase-lifecycle/spec.md`

## Summary

Implement Phase 3 (Purchase Lifecycle and Memory): purchase order generation from approved negotiations with policy-gated issuance, delivery and delay tracking with partial receipts, quality inspections, supplier invoice entry with duplicate detection, deterministic four-way reconciliation (`PurchaseOrder`, `Deliveries`, `Inspections`, `Invoices`), and verified supplier delivery/quality memory that feeds benchmarks and supplier evaluation on subsequent requirements.

## Technical Context

**Language/Version**: TypeScript 5.9, Node.js 24

**Primary Dependencies**: Next.js 16 (App Router), React 19, Tailwind CSS 4, Zod 4, better-sqlite3, Drizzle ORM

**Storage**: SQLite (WAL) via `better-sqlite3` and Drizzle migrations (`drizzle/0002_*.sql`)

**Testing**: Vitest (pure unit tests + in-memory DB + real server-action integration tests)

**Target Platform**: Node.js server, modern browsers from 360px up

**Project Type**: Single full-stack Next.js application

**Performance Goals**: PO & reconciliation dashboard and order detail pages render in <1s locally; all tables indexed by `org_id`

**Constraints**: Integer paise only; two brand colors (`#14201A` ink, `#F4F1E9` paper); every query filtered by `org_id`; every mutation transactional with an audit row; no automated payments

**Scale/Scope**: MSME organizations, dozens of active POs and hundreds of deliveries/inspections/invoices

## Constitution Check

- Production honesty: Delivery/quality metrics display `"Not yet measured"` until real PO receipts/inspections exist; no automated payments claimed. **PASS**
- Deterministic money/policy: `src/lib/purchase.ts` performs exact integer four-way reconciliation and invoice total math; PO issuance enforces `approvalThresholdPaise`. **PASS**
- Evidence over scores: Verified metrics disclose exact counts (`onTime/total`, `defective/inspected`); unmeasured suppliers stay neutral in recommendations. **PASS**
- Tenant isolation/security: `requireUser()`, `org_id` filters, `viewer` denial, `owner` threshold gate, immutable `audit_log`. **PASS**
- Smallest complete change: Single pure domain module `src/lib/purchase.ts`, five cohesive tables, one action module `src/app/actions/orders.ts`, two routes (`/app/orders`, `/app/orders/[id]`). **PASS**

## Project Structure

```text
src/
├── lib/
│   ├── db/schema.ts                # purchase_orders, deliveries, inspections, invoices, reconciliations
│   ├── purchase.ts                 # pure PO number, 4-way reconciliation, delay suggestions, verified supplier metrics
│   ├── negotiation.ts              # update evaluateSuppliersForRequirement with optional verified delivery/defect factors
│   ├── queries.ts                  # org-scoped PO, reconciliation, verified supplier metrics, benchmark + dashboard updates
│   ├── status.ts                   # PO & reconciliation status labels/transitions
│   └── validation.ts               # Zod schemas for PO, delivery, inspection, invoice, reconciliation
├── app/
│   ├── actions/orders.ts           # PO, delivery, inspection, invoice, and reconciliation server actions
│   └── (app)/app/
│       ├── orders/
│       │   ├── page.tsx            # Purchase & reconciliation dashboard
│       │   └── [id]/page.tsx       # PO workflow, deliveries, inspections, invoices, 4-way reconciliation
│       ├── negotiations/[id]/page.tsx # Generate / open PO from agreed negotiation
│       ├── requirements/[id]/page.tsx # Link to PO & feed verified metrics into SupplierEvaluator
│       ├── suppliers/[id]/page.tsx # Verified delivery/quality metrics + PO history
│       └── page.tsx                # Overview alerts: active POs, delayed deliveries, open discrepancies
├── components/
│   ├── nav.tsx                     # Add Orders nav item
│   └── ui.tsx                      # PoStatusBadge & ReconciliationStatusBadge
drizzle/
└── 0002_*.sql                      # Migration for Phase 3 tables
tests/
├── purchase.test.ts                # unit tests for 4-way reconciliation, duplicate flags, delay suggestions, verified metrics
├── db.integration.test.ts          # tenant isolation & unique PO/invoice constraints
└── actions.integration.test.ts     # end-to-end PO -> delivery -> inspection -> invoice -> reconciliation -> supplier memory
```

## Complexity Tracking

No violations.

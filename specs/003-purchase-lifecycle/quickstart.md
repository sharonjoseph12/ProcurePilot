# Quickstart & Validation Guide: Purchase Lifecycle and Memory

## Automated Checks

```bash
pnpm typecheck
pnpm test
pnpm lint
pnpm build
```

## Golden Path Manual / Browser Validation

1. **Generate & Issue PO**: Approve a negotiation for `2,000 cotton T-shirts`. Click `Generate purchase order` -> opens `/app/orders/[id]` in `draft`. Set promised delivery date and issue/approve (enforcing `approvalThresholdPaise` if > 0) -> `sent` -> `acknowledged`.
2. **Partial Receipt & Delay**: Record receipt of `1,950` units after promised date (or log a delay). Verify PO becomes `partially_delivered` with `50` units outstanding and delay recovery suggestions appear when delayed.
3. **Quality Inspection**: Record inspection of `1,950` units with `1,913` accepted and `37` defective.
4. **Invoice & Duplicate Check**: Record invoice for `2,000` units at agreed price + tax. Attempt to submit the same invoice number again and confirm duplicate rejection.
5. **Four-Way Reconciliation**: Verify reconciliation panel flags `50` missing units, `37` defective units, and invoice quantity/amount mismatch, then resolve with a resolution note and mark PO `completed`.
6. **Verified Supplier Memory**: Open the supplier's profile (`/app/suppliers/[id]`) and confirm `On-time delivery` and `Defect rate` now show verified percentages and sample sizes, and verify a new requirement for the same product uses these verified metrics in `Supplier evaluation`.

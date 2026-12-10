# Feature Specification for Supplier Sourcing

**Feature** `008-supplier-sourcing`  
**Created** 2026-12-06  
**Status** Implemented and verified  
**Source** Procurement PRD §6.2 and §14

## User Scenarios & Testing

### Find suppliers before requesting a quote (P1)

A buyer searches the workspace supplier directory inside a requirement and sees why a result is relevant before drafting outreach. The buyer can still choose any supplier without an outreach thread for that requirement.

**Independent test** Create suppliers with a matching category, previous issued orders for the same product, or neither. Verify order, evidence, search, empty state, and outreach draft from the selected result.

**Acceptance scenarios**

1. A supplier with issued orders for the same product appears before a category-only match. A supplier with neither signal appears in the remaining directory results.
2. Selecting a supplier shows the matching recorded category, prior order count and issue date range when available, and an explicit evidence gap when neither signal exists.
3. A buyer searches by supplier name, category, city or state. Clearing the search restores the full eligible list.
4. Existing outreach threads stay visible and their suppliers are excluded from new outreach. A buyer can draft a message through the existing audited workflow. A viewer has no draft control.
5. Empty directories, fully contacted directories and searches with no matches each provide a relevant next action or status. Records from other workspaces never appear.

## Requirements

- The sourcing chooser MUST use the existing workspace directory and exact normalized product history.
- Evidence MUST distinguish recorded categories from observed purchase orders. Count orders only after issuance, excluding cancelled orders. Missing data MUST remain explicit.
- Search MUST be case-insensitive and support search terms across the documented directory fields.
- The buyer MUST explicitly select a supplier before creating a draft. The application MUST preserve the current channel choices, message approval and audit behavior.

## Success Criteria

- Every displayed order count and date range matches the eligible records in the buyer's workspace.
- A buyer can complete search, review and draft from one requirement page.
- The sourcing test verifies no-match behavior, exclusion of contacted suppliers and zero records from other tenants.

## Assumptions

This is the workspace-directory slice of basic sourcing. Recorded categories indicate a possible product fit. Confirm specifications, MOQ, availability and delivery with the supplier. Public sourcing integrations and automatic follow-up are separate PRD work.

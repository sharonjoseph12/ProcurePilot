# Implementation Plan for Supplier Sourcing

Use the existing requirement page and outreach workflow. Read suppliers through the existing organization-scoped directory query and aggregate same-product issued PO evidence in one scoped query. Apply deterministic ordering, category matching and search in a pure function. Render search and the evidence for the currently selected supplier using existing form components and tokens.

## Technical Context

Next.js App Router server page, one small client select, TypeScript, Drizzle SQLite, and existing action and audit logic. No schema migration or dependency changes.

## Constitution Check

Read queries are workspace-scoped. Outreach stays on the existing role-checked and audited action. Match explanations use recorded categories and dated order evidence. Currency and approval policy are unaffected. The page uses existing controls, keyboard navigation and the two brand colors.

## Verification

Test ranking, matching, exclusions and order evidence. Run the four project checks and verify the rendered requirement form at desktop and mobile widths.

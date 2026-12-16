# Implementation Plan for Workspace Polish

Preserve the editorial identity and shared component vocabulary. Use the shadcn Sheet pattern with Radix Dialog and the documented Tailwind motion utilities, adapted to the existing tokens. Keep the desktop rail and build a compact mobile counterpart. The drawer is the focal transition, with a short slide and fade that explain where navigation came from. Dismissal is faster, and reduced motion keeps immediate feedback. Shared controls use short state transitions. No page-load choreography.

Tighten overview hierarchy and empty states, show existing reply and approval counts, and count expected deliveries from open issued POs with outstanding quantity and a promised date. Preserve semantic buttons, links, focus and tables. Guard visible write entry points with the existing workspace role.

Record the PRD audit and distinguish local checks from external-provider validation. No schema changes, seeded application data, new brand colors or changes to financial policy.

During the PRD audit, close the delivery notice routing gap as part of the Inbox workflow. Match only a clear delay signal and one explicit PO number from the unquoted message, with a uniquely matched workspace supplier and eligible order status. Use the existing inbound transaction, audit entry and notification deduplication. Surface the link from the Inbox, with buyer review before any dates or quantities are updated.

References for the local adaptation are the [shadcn Sheet documentation](https://ui.shadcn.com/docs/components/radix/sheet) and [manual styling setup](https://ui.shadcn.com/docs/installation/manual).

Share server-rendered view links through `src/components/ui.tsx`. Preserve URL selection, existing form actions and accessible table headings.

Use CSS transforms and frame-coalesced pointer input in `src/components/fluid-nav.tsx`. Preserve ordinary link navigation and static styling before hydration.

Keep the demo initializer inside registration, reuse integer landed costs and reconciliation, and verify separate owners. Animate the dock marker horizontally. Move one clipped layer with a randomized sinusoidal edge, respecting reduced motion.

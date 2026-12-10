# Tasks for Workspace Polish

- [x] T001 Audit implemented PRD workflows and outstanding requirements in `specs/010-workspace-polish/coverage.md`.
- [x] T002 Implement the two-color workspace shell, shadcn-style navigation sheet, and shared interactions in `src/components/nav.tsx` and `src/app/globals.css`.
- [x] T003 Improve landing and overview hierarchy and make viewer affordances match server permissions in `src/app/page.tsx` and `src/app/(app)/app/`.
- [x] T004 Verify checks, responsive routes, keyboard navigation, motion preferences, and buyer workflows. Update `docs/PROGRESS.md` and `docs/HANDOFF.md`.
- [x] T005 Route explicit delay notices in `src/app/api/webhooks/inbound/route.ts` and verify classification and idempotent Inbox delivery in the existing integration tests.

Verification passed with 100 tests, lint, typecheck and the direct Turbopack build. Firefox checked nine routes at 768 px and 360 px, plus buyer sourcing and follow-up. Independent motion review accepted the 360 px Sheet after recapture showed stable background width and immediate reduced-motion states.

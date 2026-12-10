# Tasks for Outreach Follow-ups

- [x] T001 Add SQLite and PostgreSQL schemas, generate a migration, and wire export and backup verification in `src/lib/db/` and `src/lib/backup.ts`.
- [x] T002 Add the validated follow-up action and scoped history query in `src/app/actions/outreach.ts`, `src/lib/validation.ts` and `src/lib/queries.ts`. Verify action eligibility, audit and retry behavior in `tests/actions.integration.test.ts`.
- [x] T003 Add the history and manual recording form to `src/app/(app)/app/requirements/[id]/page.tsx`.
- [x] T004 Run the project checks, exercise the browser workflow, and update `docs/PROGRESS.md` and `docs/HANDOFF.md`.

Verified with 99 tests, typecheck, lint, direct Turbopack build, Firefox at 360 px, upgrade from migration 0004, backup and restore, and PostgreSQL SQL export.

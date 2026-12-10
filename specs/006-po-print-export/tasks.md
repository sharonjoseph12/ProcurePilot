# Tasks: Printable Purchase Orders & Accounting CSV Export

- [x] T001 Implement pure CSV encoder with formula-injection protection (`src/lib/csv.ts`) and unit tests (`tests/csv.test.ts`)
- [x] T002 Implement authenticated `GET /api/orders/export` route scoped by `org_id` with audit logging (`src/app/api/orders/export/route.ts`)
- [x] T003 Add `<PrintButton />` (`src/components/print-button.tsx`), `@media print` styling (`src/app/globals.css`), and buttons on `src/app/(app)/app/orders/page.tsx` & `src/app/(app)/app/orders/[id]/page.tsx`
- [x] T004 Add route integration test + live Firefox verification (`Export CSV` download & print visibility) and update `docs/PROGRESS.md` & `docs/HANDOFF.md`

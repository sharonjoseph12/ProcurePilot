# Handoff

Last updated: 2026-11-22 — end of Phase 1.

## State

Working Next.js 16 app. `pnpm dev` renders the marketing page, auth, and the full workspace.
Build, typecheck, lint, and tests all pass. No git repository exists yet; nothing is committed.

```bash
pnpm install
pnpm db:migrate     # data/procurepilot.db
pnpm dev
```

## Verification status

- Covered by tests: money math, both parsers, benchmark stats, password hashing, migrations,
  tenant isolation, and the whole server-action flow (register → login → supplier →
  requirement → quote → outreach → audit), including role denial and status transitions.
- Not covered: rendered UI. No browser pass has been done. Layout, spacing, and the mobile
  sidebar are unverified by eye. Do this first.
- Not covered: the React wire format between client form and server action. Only framework
  code sits there; direct action calls pass.

## Known risks and loose ends

1. **No git repo.** `git init`, add, commit before starting Phase 2.
2. **Single-process SQLite.** Fine for one instance. Do not run two writers. Upgrade path is
   noted in `src/lib/db/index.ts`.
3. **Migration folder is resolved from `process.cwd()/drizzle`.** Works with `next start`,
   breaks if `output: "standalone"` is ever enabled without
   `outputFileTracingIncludes: { "/**": ["./drizzle/**"] }`.
4. **`pnpm.onlyBuiltDependencies` in `package.json` is ignored** by pnpm 12; the real approval
   list is `pnpm-workspace.yaml`. Harmless warning only.
5. **`DUMMY_HASH` in `src/app/actions/auth.ts`** is a literal scrypt-shaped value used to keep
   timing uniform for unknown emails. `verifyPassword` swallows parse failures, so it is safe,
   but do not "optimise" it away.
6. **Session cookie `secure` flag** follows `NODE_ENV`; override with
   `SESSION_COOKIE_SECURE=false` only for plain-HTTP production testing.
7. **Parsers are heuristics.** `tests/requirement-parser.test.ts` and
   `tests/quote-parser.test.ts` pin the current behaviour. Add a failing case there before
   "fixing" a parse; the extract step is advisory and the buyer edits the form.
8. **`approvalThresholdPaise` gates nothing.** It is displayed in Settings with a note saying so.
   Keep that honest until Phase 2 implements the gate.
9. **No rate limiting beyond login throttling** (10 failures per email per 15 minutes). Server
   actions have no CSRF token of their own; they rely on SameSite=Lax plus Next's action IDs.
10. **Empty states are intentional.** There is no seed data and no demo mode. Never add one.

## Conventions a new agent must follow

- Money in integer paise; GST in basis points. `src/lib/money.ts` only.
- Every query filters `org_id`. Every mutation is a transaction containing its audit row.
- Server actions return `ActionState`; success paths `redirect()`. Never return data.
- Pages are server components; client components only for composers, forms, nav, copy button.
- Two colors only: ink `#14201A`, paper `#F4F1E9`. Hierarchy comes from hairlines and opacity.
- Follow Ponytail: smallest complete change, no abstractions "for later".

## Files a new agent should read first

`AGENTS.md` → `docs/PROGRESS.md` → `docs/ROADMAP.md` → `.specify/memory/constitution.md` →
`specs/001-procurement-core/spec.md` → `src/lib/db/schema.ts` → `src/lib/queries.ts`.

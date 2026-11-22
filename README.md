# ProcurePilot

Procurement workspace for Indian MSMEs: capture a requirement in plain language, collect supplier
quotes, compare **landed cost**, and build price memory from your own purchases.

Phase 1 (procurement core) is complete. See `docs/ROADMAP.md` for what comes next and
`.specify/memory/constitution.md` for the engineering rules.

## Stack

Next.js 16 (App Router, server actions) · TypeScript · Tailwind 4 · SQLite (`better-sqlite3`, WAL) ·
Drizzle ORM · Zod · Vitest.

One process, one SQLite file. PostgreSQL is a Phase 5 concern.

## Run it

```bash
pnpm install
pnpm db:migrate      # creates data/procurepilot.db and applies drizzle/
pnpm dev             # http://localhost:3000
```

Checks before calling any work done:

```bash
pnpm typecheck && pnpm test && pnpm lint && pnpm build
```

## Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_PATH` | `./data/procurepilot.db` | SQLite file. Tests use `:memory:`. |
| `SESSION_COOKIE_SECURE` | unset | Set to `false` only for plain-HTTP production testing. |

Migrations in `drizzle/` are applied automatically when the app opens the database.

## Layout

```
src/app/actions/     server actions (validate → authorize → mutate → audit → redirect)
src/app/(auth)/      sign in and registration
src/app/(app)/app/   workspace: overview, requirements, suppliers, activity, settings
src/components/      shared UI, composers, form wrapper
src/lib/             money, parsers, benchmark, auth, session, audit, queries, schema
tests/               unit tests plus action-level integration tests on an in-memory database
specs/               Spec Kit spec, plan, contracts, tasks for the active feature
docs/                progress, handoff, roadmap
```

## Non-negotiable rules

- Money is integer paise. Never floats.
- Every query is scoped by `org_id`; every mutation writes an audit row.
- Two colors only: ink `#14201A`, paper `#F4F1E9`.
- Figures come from stored records. Missing evidence is labelled as not measured, never guessed.

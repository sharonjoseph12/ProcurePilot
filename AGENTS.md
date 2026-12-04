# Agent Instructions

Read these first, in order:

1. `docs/PROGRESS.md` — current phase, completed work, next task.
2. `docs/HANDOFF.md` — state of the codebase and known risks.
3. `docs/ROADMAP.md` — phase boundaries and exit criteria.
4. `.specify/memory/constitution.md` — non-negotiable rules.
5. The active spec in `specs/`.

## Rules

- Follow Ponytail: the smallest complete change. No demo data, mock paths, or placeholder features.
- Use Spec Kit artifacts. Update the spec/plan/tasks when scope changes.
- Run `pnpm typecheck && pnpm test && pnpm lint && pnpm build` before declaring a phase done.
- Update `docs/PROGRESS.md` after every meaningful unit of work.
- Keep the two-color design: ink `#14201A`, paper `#F4F1E9`. No new brand colors.
- Money is integer paise. Never use floats for money.
- Every database query is scoped by `org_id`. Mutations require owner/buyer and write an audit row.

## Token budget and handoff

After roughly 100k tokens in a session, or when a phase completes:

1. Run the checks and record results.
2. Update `docs/PROGRESS.md` and `docs/HANDOFF.md` with exact file paths, decisions, and next steps.
3. Give the user the prompt from `docs/CONTINUE_PROMPT.md` to start a fresh chat.
4. Do not start a new phase in the same exhausted chat.

The handoff must let a fresh agent continue without reading this conversation.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

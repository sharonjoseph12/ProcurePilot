# Continue prompt

Paste this into a fresh chat opened in `/home/sharon/Projects/ProcurePilot`:

---

Read, in this order: `AGENTS.md`, `docs/PROGRESS.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`,
`.specify/memory/constitution.md`, then `specs/002-negotiation/spec.md`.

ProcurePilot Phase 1 (procurement core) and Phase 2 (negotiation intelligence) are complete:
auth and organizations, suppliers, requirements with deterministic parsing and dictation,
landed-cost quotes, outreach drafts, price memory, supplier-specific negotiation strategy,
multi-variable counteroffer ledger, evidence-gated simulator, supplier evaluation, policy-gated
approvals (`approvalThresholdPaise` & `maxUnitPaise`), dashboard, audit log, and the two-color
design system. Typecheck, 62 tests, lint, build, and headless Firefox visual verification all pass.
The stack is Next.js 16 + TypeScript + Tailwind 4 + SQLite/Drizzle + Zod.

Do this next, in order:

1. Check `git status` and commit any uncommitted Phase 1/Phase 2 work if not already committed.
2. Start Phase 3 (Purchase Lifecycle and Memory) per `docs/ROADMAP.md` and `ProcurePilot_PRD.md`
   §6.9–6.12, §10, §11.5:
   - Use Spec Kit: create `specs/003-purchase-lifecycle/` (`/speckit-specify`), then `plan.md`,
     `data-model.md`, `contracts/`, and `tasks.md` before implementing.
   - Scope: Purchase orders generated from approved agreements/requirements (with PO status
     workflow), deliveries and partial receipts, quality inspections, supplier invoices, four-way
     reconciliation and discrepancy reports, and verified supplier delivery/quality/defect metrics
     feeding supplier intelligence and future recommendations.

Rules: Ponytail — smallest complete change, no abstractions or options nobody asked for. Money is
integer paise. Every query scoped by `org_id`; every mutation writes an audit row. No demo data,
no mock paths. Run `pnpm typecheck && pnpm test && pnpm lint && pnpm build` before declaring
anything done, and update `docs/PROGRESS.md` after each meaningful unit of work. Give me a fresh
handoff when this chat approaches ~100k tokens.

---

## Notes for the human

- Do not carry this chat forward; the summary above is the state.
- If the next agent needs the previous conversation, this file plus `docs/HANDOFF.md` is enough.

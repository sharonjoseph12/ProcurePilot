# Continue prompt

All planned Roadmap phases (Phases 0–5) for ProcurePilot are implemented and verified.
If continuing maintenance, deployment, or post-roadmap features in a fresh chat opened in `/home/sharon/Projects/ProcurePilot`, paste this prompt:

---

Read, in this order: `AGENTS.md`, `docs/PROGRESS.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`,
`docs/DEPLOYMENT_RUNBOOK.md`, and `.specify/memory/constitution.md`.

Roadmap phases 0–5, printable PO and CSV export, and specs `008-supplier-sourcing`, `009-outreach-follow-ups` and `010-workspace-polish` have completed implementation tasks.
Use `docs/PROGRESS.md` for the latest check results and `docs/HANDOFF.md` for deployment gaps.

Do this next:

1. Work through T013 in `specs/007-production-deployment-recovery/tasks.md`. Use the deployment runbook and quickstart to rehearse on an approved host with HTTPS, an off-host encrypted restic repository and an operator alert destination. Record seven days of freshness evidence and the independent operator walkthrough. Local implementation and rehearsal are complete.
2. Apply migrations `0005_outreach_follow_ups` and `0006_broad_luke_cage` when deploying. The requirement page now supports supplier search and logging completed follow-up attempts. Public supplier discovery under PRD §6.2 awaits an approved sourcing provider.
3. Optional post-roadmap work: PostgreSQL runtime cutover (`pnpm add pg`, async DB layer) and a live OIDC authorization-code flow, both requiring external infrastructure to verify.

Rules: Ponytail — smallest complete change, no mock data or fake buttons. Money is integer paise.
Every query scoped by `org_id`; every mutation writes an audit row. Run `pnpm typecheck && pnpm test && pnpm lint && pnpm build`
before declaring anything done.

Use `specs/010-workspace-polish/coverage.md` for PRD coverage and outstanding verification.

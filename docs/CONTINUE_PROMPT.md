# Continue prompt

All planned Roadmap phases (Phases 0–5) for ProcurePilot are implemented and verified.
If continuing maintenance, deployment, or post-roadmap features in a fresh chat opened in `/home/sharon/Projects/ProcurePilot`, paste this prompt:

---

Continue ProcurePilot from spec 022. Follow AGENTS.md in order. Verify reply revisions in two authenticated sessions and review supplier credit evidence next. Keep pitch work paused.

Read, in this order: `AGENTS.md`, `docs/PROGRESS.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`,
`docs/DEPLOYMENT_RUNBOOK.md`, and `.specify/memory/constitution.md`.

Roadmap phases 0–5, printable PO and CSV export, and specs `008-supplier-sourcing`, `009-outreach-follow-ups` `010-workspace-polish` and `011-delivery-queues` have completed implementation tasks.
Use `docs/PROGRESS.md` for the latest check results and `docs/HANDOFF.md` for deployment gaps.

Review `specs/017-supplier-conversations/tasks.md` and migration 0008 before testing supplier communications. Read `docs/PRODUCT_RESEARCH.md` and `specs/016-offer-review/tasks.md`. Review completed agreement protection in `specs/018-agreement-review/tasks.md`. Review `docs/BUYER_STRATEGY.md` and `specs/019-buyer-outcomes/tasks.md` before expanding the buyer workflow. Prioritize supplier credit evidence and source-linked supplier revisions.

Review Spec 015 in `specs/015-workspace-insights/tasks.md`. See `docs/COMPETITION.md` for historical price imports, WhatsApp TXT review and local OCR.
For the competition, read `docs/COMPETITION.md`, check Specs 013 and 014 with `pnpm ai:check` and rehearse offline drafting and the discount warning. Keep LOCAL_AI=true.

Resume `specs/012-channel-workspace/tasks.md` at T005. Follow the Supplier channels section of `docs/DEPLOYMENT_RUNBOOK.md` for WaCRM and Resend verification. Check for approved accounts, HTTPS and explicit test-send authorization first. Keep secrets out of chat and logs.

Do this next:

1. Work through T013 in `specs/007-production-deployment-recovery/tasks.md`. Use the deployment runbook and quickstart to rehearse on an approved host with HTTPS, an off-host encrypted restic repository and an operator alert destination. Record seven days of freshness evidence and the independent operator walkthrough. Local implementation and rehearsal are complete.
2. Apply migrations `0005_outreach_follow_ups` and `0006_broad_luke_cage` when deploying. The requirement page now supports supplier search and logging completed follow-up attempts. Public supplier discovery under PRD §6.2 awaits an approved sourcing provider.
3. Optional post-roadmap work: PostgreSQL runtime cutover (`pnpm add pg`, async DB layer) and a live OIDC authorization-code flow, both requiring external infrastructure to verify.

Rules: Ponytail — smallest complete change, no mock data or fake buttons. Money is integer paise.
Every query scoped by `org_id`; every mutation writes an audit row. Run `pnpm typecheck && pnpm test && pnpm lint && pnpm build`
before declaring anything done.

Use `specs/010-workspace-polish/coverage.md` for PRD coverage and outstanding verification.

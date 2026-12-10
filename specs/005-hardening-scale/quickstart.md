# Quickstart: Hardening and Scale Verification

1. Run schema migration (`0004`) via `pnpm db:migrate` or app boot.
2. Owner signs into `/app/settings`:
   - Invite a buyer in `Team & access`, copy `/invite/<token>`, open in another browser/incognito, accept invite, verify `/app` access as buyer.
   - Owner changes role or disables buyer -> verify buyer's next `/app` request redirects cleanly to `/login`.
   - Owner revokes other sessions or changes password -> prior sessions invalidate immediately.
3. Run online backup & restore drill:
   - `pnpm db:backup /tmp/pp-backup.db`
   - `pnpm db:restore /tmp/pp-backup.db /tmp/pp-restored.db`
   - Verify integrity (`ok`), foreign keys (`0` violations), and row parity.
4. Generate PostgreSQL cutover schema/export (`pnpm db:pg-export /tmp/pp-pg-export.sql`) and consult `docs/DEPLOYMENT_RUNBOOK.md`.
5. Check `GET /api/health` returns `200` and `pnpm typecheck && pnpm test && pnpm lint && pnpm build` passes cleanly.

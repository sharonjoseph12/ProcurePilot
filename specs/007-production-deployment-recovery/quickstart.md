# Production Rehearsal

Use a production-equivalent Linux host with a TLS hostname, a separate monitoring runner, an encrypted off-host restic repository, and a configured test alert destination. Use isolated storage and representative procurement records with at least one original supplier document. Keep outbound supplier integrations disabled during the restore drill.

1. Run `pnpm typecheck && pnpm test && pnpm lint && pnpm build`. Follow `docs/DEPLOYMENT_RUNBOOK.md` to provision storage, run `pnpm db:migrate`, start the release, and record its release and readiness time.
2. Sign in over HTTPS as a buyer. Create a requirement and stage a supplier document in the Inbox. Download the original before and after a service restart. Verify a viewer cannot mutate, that another workspace receives 404 for the download, and that missing storage triggers a redacted unhealthy response without recreating the database.
3. Run `ops/backup.sh`. Record the eligible off-host snapshot ID. Submit an upload during a subsequent backup and check that every committed reference captured in the resulting snapshot has its original file.
4. Restore the exact snapshot with `restic restore <snapshot-id> --target <new-download-dir> --verify`. Run `pnpm db:recovery restore <downloaded-bundle> <new-restore-dir>`. Start the app with isolated database and upload roots. Sign in and download the restored original. Record counts, database integrity, failed or passed status, and elapsed time.
5. In an isolated rehearsal, tamper with a copied bundle, and separately interrupt a publisher run. Confirm verification rejects the damaged bundle and the previous eligible snapshot remains available.
6. Simulate unavailable readiness and an over-age eligible snapshot in the rehearsal environment. Check alert arrival within five minutes. Record seven days of scheduled backup freshness and have a second operator deploy and locate a verified point using the runbook.

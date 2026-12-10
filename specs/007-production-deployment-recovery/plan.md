# Implementation Plan for Production Deployment and Recovery

**Feature** `007-production-deployment-recovery`  
**Date** 2026-12-06  
**Specification** [Feature specification](spec.md)

## Summary

Deploy the existing application as one Node.js process behind HTTPS. Use the SQLite online backup to select committed records, package the original files referenced by that snapshot, and publish the verified bundle to an encrypted off-host repository. Rehearse recovery with isolated storage and exercise readiness and backup alerts from a separate host.

## Technical Context

- **Runtime** Next.js App Router, TypeScript, Node.js, pnpm, Drizzle and better-sqlite3.
- **Storage** Persistent SQLite WAL database and upload directory. An operator-provided off-host restic repository holds encrypted recovery points.
- **Deployment** Linux service manager restarts the application. An operator-provided HTTPS reverse proxy terminates TLS. The app listens on loopback.
- **Monitoring** An off-host runner polls readiness and the timestamp of the newest complete published backup every minute and uses the operator's existing alert destination. A separate schedule starts a backup every 12 hours to leave margin within the 24-hour window.
- **Verification** Vitest with temporary SQLite and upload directories, the four repository checks, and the production-equivalent rehearsal in [quickstart.md](quickstart.md).
- **Targets** Restore a representative dataset within 60 minutes, alert within five minutes, and gather seven days of backup freshness evidence.

## Constitution Check

Pre-design and post-design review passed. The authenticated document route scopes lookup by organization and only serves an original file linked to a real record. Existing authorization and mutation auditing remain part of release verification. Backup reads span tenants only in an operator CLI over the offline snapshot. Money and policy logic stay in existing deterministic modules. The design reuses the existing SQLite tools, keeps operational metadata out of the app database, and adds one link using existing styles. Operational and application checks are required before marking the phase complete.

## Project Structure

| Area | Paths |
| --- | --- |
| Spec Kit design | `specs/007-production-deployment-recovery/{plan,research,data-model,quickstart,tasks}.md`, `specs/007-production-deployment-recovery/contracts/operations.md` |
| Deploy and monitor | `docs/DEPLOYMENT_RUNBOOK.md`, `ops/procurepilot.service`, `ops/monitor.sh`, `src/app/api/health/route.ts` |
| Download original documents | `src/app/api/documents/[id]/route.ts`, `src/app/(app)/app/inbox/page.tsx`, `src/lib/document-extract.ts`, `src/lib/queries.ts` |
| Create and restore recovery points | `src/lib/backup.ts`, `src/lib/db/recovery.ts`, `package.json`, `ops/backup.sh` |
| Regression checks | `tests/deployment-recovery.test.ts`, `tests/hardening-scale.test.ts` |

The host, repository, HTTPS identity, and alert destination are external deployment inputs. The application and CLI can be implemented and tested locally before those inputs are available.

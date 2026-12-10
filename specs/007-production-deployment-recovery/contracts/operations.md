# Operations Contracts

## Startup and readiness

Migrate a provisioned persistent database as an explicit deployment step. The service checks the configured database file and upload root before startup. Its public HTTPS `GET /api/health` returns 200 when ready or 503 when storage checks fail, with no tenant data, filesystem paths, or raw exception text. A probe must never initialize lost storage. The reverse proxy redirects HTTP to HTTPS and the application issues Secure cookies.

## Original documents

`GET /api/documents/[id]` requires an authenticated workspace member. A successful response downloads the recorded original as an attachment with a safe filename and a private, non-cacheable response. Missing records, cross-workspace IDs and missing or invalid stored files produce 404. Requests without a valid session return 401. The Inbox links to this route from the existing document record.

## Recovery commands

- `pnpm db:recovery create <new-staging-dir>` reads the configured database and upload root. On success the staging directory contains a database, referenced uploads and a manifest. Failures exit nonzero and identify the failed component without publishing a recovery point.
- `ops/backup.sh` creates private staging, backs it up to the configured restic repository, and records success only after restic exits zero. Use a separate success tag added to that exact snapshot after backup so partial snapshots cannot qualify. A concurrent or failed run must leave the last eligible point intact.
- `pnpm db:recovery restore <downloaded-bundle> <new-restore-dir>` requires a fresh isolated target, rejects production paths and pre-existing targets, checks the manifest, hashes, counts and relationships, then copies and rebinds uploads to the isolated target. On failure it exits nonzero and does not signal readiness. The operator records the original-document access outcome separately.

## Alerts

`ops/monitor.sh` runs from outside the application host. Every minute it checks HTTPS readiness and the age of the latest eligible repository snapshot using its capture timestamp. Missing recovery points, unavailable monitoring inputs or snapshots older than 24 hours raise a signal. The alert destination receives the affected service or backup check and a status reason without credentials or tenant records.

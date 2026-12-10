# Research for Production Deployment and Recovery

## Database and file consistency

**Decision** Take an online SQLite snapshot first. Select upload references from that snapshot and copy only those files into private staging. Verify every file against its database digest before publication.

**Rationale** The current upload flows write files to unique paths before inserting document rows. Uploads committed after the snapshot belong to a later recovery point. The existing database-only report counts a subset of tables, so the bundle must count all application tables and verify database integrity and relationships. [SQLite Online Backup API](https://sqlite.org/backup.html)

**Alternatives considered** Copying the live database and upload tree requires coordinating SQLite WAL state and file changes. Stopping the application for every scheduled backup adds downtime.

## Relocation and file access

**Decision** Store paths relative to the upload root in the bundle manifest. During restore, verify the bundle first, then rebase matching paths in the isolated SQLite copy to the new upload root. Add an authenticated original-document download to the existing Inbox.

**Rationale** Existing database rows store absolute paths and the Inbox exposes extraction results. The recovery drill must prove the original file opens under the new root. Validate both lexical and resolved path containment and reject symbolic links in bundle content. Preserve existing persisted upload records and their hashes.

**Alternatives considered** Recreating the production absolute path limits isolated rehearsals on the same machine. A storage migration adds scope when restore-time rebasing is sufficient.

## Publication and monitoring

**Decision** Use restic for encrypted off-host storage. Publish only complete, verified staging directories and check the publisher's exit status. Poll readiness and backup freshness off-host.

**Rationale** An external runner can alert when the application host is unavailable. A successful SQLite copy alone says nothing about off-host recoverability. The monitoring contract must distinguish publication success from partial snapshots and use capture time to measure available recovery age. [restic backup](https://restic.readthedocs.io/en/stable/040_backup.html) · [restic restore](https://restic.readthedocs.io/en/stable/050_restore.html)

**Alternatives considered** A heartbeat emitted only by a successful backup cannot independently distinguish stale backups from a dead monitoring process. Application-built encryption and storage would add key-management and transport code.

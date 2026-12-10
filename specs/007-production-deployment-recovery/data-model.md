# Data Model for Production Deployment and Recovery

| Field | Rule |
| --- | --- |
| `DeploymentRecord.release` | Identifies an immutable release, such as a Git revision. |
| `DeploymentRecord.readyAt` | UTC time of the first successful readiness check after deployment. |
| `RecoveryPoint.capturedAt` | UTC timestamp recorded immediately before the database snapshot starts. |
| `RecoveryPoint.databaseSha256` | SHA-256 digest of the packaged SQLite file before restore-time rebasing. |
| `RecoveryPoint.rowCounts` | Nonnegative counts keyed by all application table names in the snapshot. |
| `RecoveryPoint.documents` | One entry per committed document reference, including its tenant, record ID, relative path and stored SHA-256 digest. Paths must stay within the archive upload subtree. |
| `RecoveryPoint.snapshotId` | Off-host identifier eligible for monitoring only after successful publication. Absent for failed runs. |
| `RestoreDrill.snapshotId` | The selected published snapshot, identified explicitly before verification. |
| `RestoreDrill.elapsedMs` | Nonnegative duration from restore start through final verification. |
| `RestoreDrill.passed` | True only when the database, referenced files, and buyer access checks all pass. |

Operational records live in manifests, publication metadata and operator evidence. The production application schema remains the source of existing document and workspace records. A recovery point progresses from staging to verified locally to published. Any failure before publication leaves the prior recovery point available.

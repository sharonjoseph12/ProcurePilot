# Contracts: Hardening and Scale

## HTTP Endpoints

- `GET /api/health` (`src/app/api/health/route.ts`):
  - Returns `200` (`{ status: "ok", backend: "sqlite", latencyMs, integrityOk, uptimeSeconds, timestamp }`) or `503` on failure. Zero secret leakage.
- `POST /api/webhooks/inbound` (`src/app/api/webhooks/inbound/route.ts`):
  - Enforces durable rate limit (`60 req / 60s` per source key), returning `429` with `Retry-After` when exceeded and recording `system_events`.

## Team, Session & SSO Actions (`src/app/actions/team.ts`)

| Action | Role | Behavior |
|---|---|---|
| `inviteTeamMember` | owner | Validates email & role, blocks existing org user or active pending invite, creates `invitations` with sha256 token hash (7d TTL), returns invite URL (`/invite/<token>`) in `ActionState` extension/data without leaking tokens in audit log. |
| `revokeInvitation` | owner | Sets `revoked_at` on org invitation, writes audit row. |
| `updateMemberRole` | owner | Updates member role (`owner`/`buyer`/`viewer`), blocks removing last active `owner` or self-demotion, writes audit row. |
| `setMemberDisabled` | owner | Sets/clears `disabled_at` on member, deletes all active sessions for disabled user, blocks disabling self or last active `owner`, writes audit row. |
| `acceptInvitation` | public | Rate-limited token lookup (`hashSessionToken(token)`), verifies expiry/revocation/reuse & global email uniqueness, inserts `users` row + marks `accepted_at` + writes audit row, sets `httpOnly` session cookie, redirects `/app`. |
| `revokeOtherSessions` | all logged-in | Deletes all `sessions` rows for `user.id` except the active cookie's hashed token, writes audit row. |
| `updateSsoConfig` | owner | Validates domain + HTTPS `ssoIssuerUrl`, stores workspace SSO readiness metadata, writes audit row. |

## Backup, Restore & PG Export (`src/lib/backup.ts`, `src/lib/db/pg-export.ts`)

- `createSqliteBackup(dbPath, outPath)` -> atomic `.backup()` + `PRAGMA integrity_check` + SHA-256 + byte size.
- `verifyBackupAndRestoreDrill(backupPath, restoreTargetPath)` -> integrity check + FK check + row count audit + `.backup(restoreTargetPath)` recovery verification.
- `exportSqliteToPgSql(sqlite)` -> topological DDL + `INSERT` script compatible with `src/lib/db/postgres-schema.ts`.

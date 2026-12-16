# ProcurePilot Deployment & Operations Runbook

## 1. Environment Configuration

Required / recommended production environment variables (see [`.env.example`](file:///home/sharon/Projects/ProcurePilot/.env.example)):

- `DATABASE_PATH` — Persistent SQLite volume path (e.g., `/var/lib/procurepilot/procurepilot.db`), or `DATABASE_URL` when cutting over to PostgreSQL.
- `UPLOAD_DIR` — Persistent directory/mount for supplier PDF/image uploads (`<= 8 MB` per file).
- `SESSION_COOKIE_SECURE=true` — Enforce `Secure` flag on `httpOnly` `pp_session` cookies behind TLS termination.
- Optional integrations: `GEMINI_API_KEY` / `OPENAI_API_KEY` (extraction/drafting), `WHATSAPP_*` (Meta Cloud API), `RESEND_API_KEY` + `EMAIL_FROM`, `APP_BASE_URL` (invite links), `OIDC_*` (enterprise SSO readiness).

## 2. Database Backup & Verified Restore Drill

Run atomic online SQLite backups safely while traffic is live (uses SQLite's page-level `.backup()` API under WAL mode):

```bash
pnpm db:backup /var/backups/procurepilot/backup-$(date -u +%Y%m%dT%H%M%SZ).db
```

Verify backup integrity (`PRAGMA integrity_check`, `PRAGMA foreign_key_check`, SHA-256, and row-count parity) and practice recovery into an isolated path:

```bash
pnpm db:restore /var/backups/procurepilot/latest.db /tmp/restore-drill.db
```

Recommendation: schedule nightly backups, verify monthly restore drills, and archive off-host encrypted copies.

## 3. PostgreSQL Cutover Procedure

When scaling beyond a single Node process (multi-instance deployment or high concurrent write load):

1. Provision PostgreSQL 16+ with connection pooling (`pgbouncer` / pooled URL in `DATABASE_URL`).
2. Push/generate migrations from `src/lib/db/postgres-schema.ts` (`drizzle-orm/pg-core`, keeping integer paise in `bigint` to prevent currency overflow).
3. Export SQLite data in topological FK-safe order (`PG_TABLE_ORDER`):
   ```bash
   pnpm db:pg-export /tmp/procurepilot-pg.sql
   psql "$DATABASE_URL" -f /tmp/procurepilot-pg.sql
   ```
4. Install `pg` (`pnpm add pg`) and swap `src/lib/db/index.ts` from `better-sqlite3` to `drizzle-orm/node-postgres` (`pg.Pool`).

## 4. Health Monitoring & SLOs

- **Readiness probe**: `GET /api/health` (returns HTTP `200` with `integrityOk: true` and `latencyMs`; `503` when DB check fails).
- **Target SLOs**: `/api/health` latency `< 100ms`, 99.9% availability, zero `SQLITE_BUSY` errors under `busy_timeout = 5000`, inbound webhook rate limit `60 req/min` per client/token.
- **Diagnostics**: Workspace owners can inspect persisted `system_events` under **Settings → System health & telemetry** and review all mutations in **Activity**.

## 5. Incident & Secret Rotation Checklist

- **Compromised user or departed employee**: In **Settings → Team & access**, click **Disable** on the member. All active DB sessions for that user are deleted immediately and `getSessionUser()` rejects their token.
- **Password change / session takeover**: Changing password invalidates all existing DB sessions (`revokeAllUserSessions`), or users can click **Sign out other devices**.
- **Webhook token leak**: Owner rotates `inbound_webhook_token` in **Settings → Integrations & webhooks**; old tokens immediately return `401`.

## Single-instance production deployment

Use a dedicated Linux service account, an approved HTTPS hostname, and storage mounted independently
of the release. Provision a persistent SQLite directory and an upload directory writable by the
service account. Store absolute `DATABASE_PATH`, `UPLOAD_DIR`, `APP_BASE_URL`, and
`SESSION_COOKIE_SECURE=true` in a private systemd environment file. Keep repository and alert
credentials in private files on the corresponding runners. Use separate locations for production
data, backup staging, and isolated restore drills.

### Start a release

Build the release, then set up the service with the privileged operator account. Match the
paths in `ops/procurepilot.service` to the release location and ensure pnpm and Node.js are
available on the service's PATH. For mounted storage, set `RequiresMountsFor=` in a systemd
drop-in to cover the actual mount paths. Protect `app.env` and keep upload storage outside
the public web root. Set `APP_BASE_URL` to the public HTTPS origin.

1. Record the Git revision and run the repository checks.
2. For the initial installation, create the persistent directories and run `pnpm db:migrate`
   under the service account with the configured environment. For an upgrade, verify a recent
   recovery point first, stop the service for migration, then run the migration against the
   existing path. Investigate a missing database before running migration on an existing deployment.
3. Install the unit, reload systemd, and enable and start `procurepilot.service`.
   Use `systemctl status procurepilot` and `journalctl -u procurepilot` to inspect startup.
4. Configure the reverse proxy to redirect HTTP to HTTPS and forward the HTTPS origin to
   `http://127.0.0.1:3000`. Preserve the original Host header and set
   `X-Forwarded-Proto: https`. Ensure the proxy accepts the application's upload body size.
5. Check `curl --fail https://<hostname>/api/health` and record the first successful check.
   Sign in, save a procurement record and upload a source file. Restart the service and verify
   both remain available. Verify a viewer cannot write and a different workspace cannot download
   the original document.

### Publish and monitor recovery points

The publisher uses GNU Bash, coreutils, flock, jq, pnpm and restic. Initialize an encrypted
restic repository on a different host or a remote backup service. Export `RESTIC_REPOSITORY`,
`RESTIC_PASSWORD_FILE` and any backend credentials using private operator configuration.
Keep the repository password recoverable off-host. Use an absolute `PP_BACKUP_STAGING` directory
writable only by the publishing account. Set `PP_BACKUP_NAME` to a unique deployment identifier
and use the same value on the publisher and monitor. Give the publisher database and upload
read access and the repository permissions needed to back up and tag a snapshot.

- From the release working directory, schedule `ops/backup.sh` every 12 hours in the
  production environment. A cron entry can use `0 */12 * * *` and a private wrapper that loads
  the backup settings and changes to the release directory before execution.
- From a separate runner, schedule `ops/monitor.sh` once per minute with limited repository
  credentials and `PP_HEALTH_URL` pointing to the public readiness URL.
  Set `PP_ALERT_URL` to an approved HTTPS webhook accepting the JSON fields
  `deployment`, `check`, and `reason`. Use an operator-managed adapter if the alert destination
  requires a different payload. The monitor uses curl, jq, GNU timeout and restic.
- Check published snapshots with
  `restic snapshots --host "$PP_BACKUP_NAME" --tag procurepilot-verified`.
  Only this tag marks a complete publication. A failed or interrupted upload may leave an
  untagged snapshot. Preserve previous verified snapshots according to the operator's retention
  policy, and review both runner logs when alerts indicate repeated failure.

### Isolated restore drill

1. Select an explicit tagged snapshot ID and record it with the drill start time. Restore to
   a new private download directory using
   `restic restore <snapshot-id> --target <download-dir> --verify`.
2. Keep the production `DATABASE_PATH` and `UPLOAD_DIR` in the CLI environment so it can reject
   overlapping targets. Run
   `pnpm db:recovery restore <download-dir>/bundle <new-restore-dir>`.
   A successful result lists the verified row counts, file count, relocated paths and elapsed time.
3. Start an isolated app against those restored paths, with separate hostname or port and
   outbound supplier integrations disabled. Restrict access to the drill environment. Sign in
   with an authorized rehearsal user and download an original from Inbox. Compare its bytes with
   the source document and record the full drill duration and outcome.
4. Rehearse a damaged bundle and an interrupted backup using separate test directories.
   Confirm the restore command fails without exposing a usable target and the last verified
   off-host recovery point remains available.
5. Rehearse readiness loss and a backup older than 24 hours. Confirm alert delivery within five
   minutes for each case. Record seven days of scheduled backup freshness and have a second
   operator deploy and locate a verified snapshot from this runbook.

## Supplier channels

Set APP_BASE_URL to the public HTTPS origin. In Settings → Integrations, copy the workspace ID and the endpoint ending in `/api/webhooks/inbound`. Keep provider keys and signing secrets in server configuration. The custom forwarding token is separate. Preserve raw request bodies and signature headers at the reverse proxy and keep the clock synchronized within five minutes.

### Direct Meta WhatsApp

Use the intended workspace ID for WHATSAPP_ORG_ID. Set WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_APP_SECRET from the [Meta dashboard](https://developers.facebook.com/apps/). Save the same phone ID in workspace settings. Generate a private WHATSAPP_VERIFY_TOKEN once and enter the same string in the [Meta webhook configuration](https://developers.facebook.com/docs/graph-api/webhooks/getting-started). Subscribe to incoming messages. Keep secrets in server configuration.

### WhatsApp through WaCRM

1. Connect the WhatsApp Business number to [WaCRM](https://github.com/ArnasDon/wacrm) through Meta. Use a dedicated procurement account since incoming events can include unknown senders. Self-hosting still incurs infrastructure costs and [Meta pricing](https://business.whatsapp.com/products/platform-pricing) applies.
2. Set WACRM_BASE_URL to the HTTPS origin and WACRM_ORG_ID to the ProcurePilot workspace ID. Set WACRM_API_KEY with contacts:read and messages:send. Use the WaCRM account ID from GET /api/v1/me for WACRM_ACCOUNT_ID.
3. With separate webhooks:manage access, register the ProcurePilot endpoint via POST /api/v1/webhooks with `{"url":"https://your-host/api/webhooks/inbound","events":["message.received"]}`. Save the returned secret as WACRM_WEBHOOK_SECRET. See the [WaCRM API](https://github.com/ArnasDon/wacrm/blob/main/docs/public-api.md).
4. WaCRM takes precedence over direct Meta dispatch for the configured workspace. Avoid registering duplicate feeds. Only text sending is implemented. For a reply use an open 24-hour customer service window. Initiating contact outside that window requires an approved template through another supported interface.

### Email through Resend

1. Verify the sending domain and set EMAIL_FROM and RESEND_API_KEY. The key must also allow [received email retrieval](https://resend.com/docs/dashboard/receiving/get-email-content).
2. Enable receiving on a dedicated address, save that address in Settings → Integrations and set RESEND_INBOUND_ORG_ID to the workspace ID. Supplier dispatch uses this address for Reply-To. RESEND_INBOUND_ORG_ID also limits outbound email and invitations to this workspace, even for send-only configurations.
3. Subscribe the public endpoint to email.received and store the [signing secret](https://resend.com/docs/webhooks/verify-webhooks-requests) in RESEND_WEBHOOK_SECRET. Only mail addressed to the saved recipient is staged. Review original attachments or HTML in Resend.

### Operator check

Restart after configuration. Settings reflects configuration presence only. With approved test contacts, send a new text quote into each channel. Confirm one item per message in Inbox → Supplier replies, including after a signed replay. Check sender and terms before confirming the requirement. Inspect Outgoing and provider delivery logs for a buyer-approved reply. Provider acceptance alone does not prove delivery. Monitor failed deliveries, especially single-attempt WaCRM events. A 401 indicates invalid authentication or routing, 204 indicates an ignored event and 502 indicates provider lookup failure. Check provider history before retrying. No history sync runs automatically.

## Spec 015 rollout

Back up SQLite, then apply `drizzle/0007_price_history.sql` with `pnpm db:migrate` before starting the new service. The release must include `scripts/read-image.mjs`, Sharp, Tesseract.js and the packaged English language data. Scanned PDF rendering requires Poppler's `pdftoppm` on PATH. The app reads the first scanned page only. Verify the extracted values against the source. A failed or busy worker leaves manual review available. Ordinary embedded-text PDFs continue through the text parser.

### Supplier reply revisions

Back up SQLite, stop the existing service and run `pnpm db:migrate` on the configured database before deploying the revision editor. Migration `drizzle/0009_reply_revisions.sql` adds an optional foreign key and unique source index to negotiation rounds. Existing manual rounds remain unlinked. Restart the service after migration so cached connections see the column.

In Inbox → Supplier replies, open a pending message matched to a known supplier. Choose Review revision beside its active requirement. Check the sender, billing unit, amount, carried charges and delivery date. Revisions keep the original tax treatment and expiry. Use the new quote form if these changed. Confirm the review and record it only for a genuine supplier offer. Verify the new ledger entry opens the original message and the message opens the same round. Agreement approval remains separate.

### Gmail session access

Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REDIRECT_URI on the server. Register the exact callback http://localhost:3000/api/auth/gmail/callback for local development. Use the HTTPS origin with the same path for deployment. Exclude callback query strings from proxy logs. Enable Gmail API and add authorized test accounts while the Google client is in testing.

Sign into ProcurePilot on the registered origin as an owner or buyer. Open Settings → Integrations → Connect Gmail. Grant read-only access in Google, verify the displayed address and search for supplier mail. Review the source before importing. The selected plain text, including quoted history, becomes visible to the workspace. Attachments and HTML-only bodies are unsupported. No background sync. Disconnect locally clears the current session connection. Remove the grant at https://myaccount.google.com/connections to revoke Google access.

# Data Model: Hardening and Scale

## Modified Tables

- `organizations`:
  - `sso_domain` (`text not null default ''`)
  - `sso_provider` (`text not null default ''` — `"" | "oidc"`)
  - `sso_issuer_url` (`text not null default ''`)
  - `sso_enabled` (`integer(boolean) not null default false`)
- `users`:
  - `disabled_at` (`text` nullable)

## New Tables

1. `invitations`
   - `id` (PK), `org_id` (FK `organizations` cascade), `email`, `role` (`owner | buyer | viewer`), `token_hash` (unique), `invited_by` (FK `users`), `expires_at`, `accepted_at` (nullable), `revoked_at` (nullable), `created_at`.
   - Indexes: `invitations_org_idx (org_id, created_at)`, `invitations_token_idx` unique `(token_hash)`.
2. `rate_limits`
   - `key` (PK), `count` (`integer not null`), `reset_at` (`integer not null` epoch ms).
3. `system_events`
   - `id` (PK), `org_id` (nullable FK `organizations` cascade), `level` (`info | warn | error`), `event`, `request_id`, `entity_type`, `entity_id`, `duration_ms` (`integer` nullable), `message`, `detail`, `created_at`.
   - Index: `system_events_org_idx (org_id, created_at)`.

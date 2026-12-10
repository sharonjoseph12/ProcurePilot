# Implementation Plan for Outreach Follow-ups

Add an append-only `outreach_follow_ups` table in SQLite and the matching PostgreSQL schema and export order. Existing rows need no backfill. Store the outreach reference, workspace, submission UUID, channel, trimmed notes, authenticated actor, and ISO creation timestamp. Index the workspace and outreach reference. Add this table to backup verification.

Use a role-checked server action with a single immediate transaction for eligibility, insert and audit. Use a form-specific UUID as the retry key, scoped on lookup to the workspace and thread. Retrieve history with one workspace-scoped query for the requirement, and render it in the existing outreach disclosure. Keep contact sending and response-status handling on their existing paths.

This design passes the constitution gates for production evidence, auditability, workspace isolation and the established design system. Verify migration from the previous schema, PostgreSQL export parity, action constraints, and the rendered buyer flow.

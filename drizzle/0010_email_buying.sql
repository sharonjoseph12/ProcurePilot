CREATE TABLE buying_threads (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  creator TEXT NOT NULL REFERENCES users(id),
  mailbox TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX buying_org_idx ON buying_threads(org_id, updated_at);

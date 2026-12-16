# Plan

Add an optional requirement reference to inbound messages. Scope matches by tenant, contact, channel and open request. Keep confirmed links and suggested links distinguishable. Build chronological conversations from existing records and reuse audited actions. Use a single transaction for draft batches. Verify with isolated SQLite tests, frontend checks and production build.

Enforce provider workspace IDs in status, dispatch and Meta inbound routing. Verify isolation without network requests.

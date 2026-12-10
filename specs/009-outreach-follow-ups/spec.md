# Feature Specification for Outreach Follow-ups

**Feature** `009-outreach-follow-ups`  
**Status** Implemented and verified  
**Source** Procurement PRD §6.2

## User Scenarios & Testing

A buyer records an attempt they already made to contact a supplier from an existing unanswered outreach thread. The buyer or a viewer can review the resulting history on that thread.

1. Given a sent or no-response thread on an open requirement, an owner or buyer can record the actual contact channel and optional notes. History shows who recorded it and when, newest first.
2. The recorded event leaves the original outreach message, send and reply timestamps, and response status intact. Saving a record only logs the attempt.
3. Drafted or answered threads, closed or cancelled requirements, and viewer accounts cannot add attempts. Cross-workspace access is denied.
4. Retrying the same submission creates one follow-up and one audit event. A separate submission can record a distinct attempt.

## Requirements

- Store append-only attempts attached to the workspace outreach thread.
- Support phone, WhatsApp, and email as recordable channels. Limit optional notes to 500 characters.
- Record actor and timestamp from the authenticated session and server clock.
- Keep existing history available when a supplier later responds or the requirement closes.

## Success Criteria

A buyer can record and find a follow-up on the requirement page. A retried form submission produces exactly one row and audit event. Existing outreach history and statuses remain accurate across eligible and ineligible scenarios.

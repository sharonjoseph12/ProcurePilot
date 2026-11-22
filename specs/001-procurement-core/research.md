# Research: Procurement Core

## Decision: deterministic extraction before LLM

**Choice**: Ship a tested rule-based parser for requirements and supplier quotes in Phase 1.

**Rationale**: The PRD requires confirmation of extracted fields and warns against inaccurate
extraction. A deterministic parser is auditable, free, offline, and correct for common Indian MSME
phrasing. LLM extraction is additive in Phase 4, behind the same confirmation UI.

**Rejected**: Calling an LLM on every keystroke now. Adds cost, latency, secrets, and untestable
behavior before the workflow is validated.

## Decision: SQLite via better-sqlite3 for Phase 1

**Choice**: Single-file SQLite with WAL, synchronous prepared statements, explicit migrations.

**Rationale**: One Node process serves an MSME workspace. SQLite removes infrastructure work while
keeping relational integrity, transactions, and backup simplicity. Drizzle keeps queries typed, so the
Phase 5 PostgreSQL move is a driver/schema change rather than a rewrite.

**Rejected**: PostgreSQL now. No database service is available in this environment, and the Phase 1
load does not justify it. Recorded as a `shortcut:` in the data layer.

## Decision: opaque database sessions, custom auth

**Choice**: scrypt password hashing, 256-bit opaque session tokens stored as SHA-256 hashes, httpOnly
SameSite=Lax cookies, DB-backed login throttling.

**Rationale**: The flow is small and security-critical; a well-understood implementation with tests is
safer than a large auth dependency for one credential type. No third-party service is required.

**Rejected**: Supabase Auth. It adds a hosted dependency and its own data model before the product is
validated. Revisit when SSO and invitations arrive.

## Decision: integer paise everywhere

**Choice**: All amounts are integer paise in storage and arithmetic. Rupee strings are parsed at the
boundary and formatted at render time. Rounding is half-up only at the final unit-cost step.

**Rationale**: Floats lose money. Auditable totals must reconcile exactly. GST is stored in basis
points (1800 = 18%).

**Rejected**: Decimal.js. Unnecessary when the domain uses whole paise and integer arithmetic.

## Decision: benchmark from own records with explicit confidence

**Choice**: Median, min, max, and IQR of landed unit costs for the normalized product; confidence is
low (<3 samples), medium (3–7), high (≥8). The UI states the source and date span.

**Rationale**: PRD §6.4 requires data freshness and confidence and forbids presenting estimates as
live market prices. Small samples are labelled, not hidden.

**Rejected**: External market-price scraping. Out of scope and legally/operationally fragile.

## Decision: CSS-first two-color design

**Choice**: CSS variables and component classes on top of Tailwind layout utilities; ink `#14201A`,
paper `#F4F1E9`; system fonts; hairlines and opacity for hierarchy.

**Rationale**: Enforces the constraint, keeps markup readable, and avoids a component library. Status
is conveyed with text, so the palette stays accessible.

**Rejected**: A UI kit with its own palette and a dark mode in Phase 1. Both add surface area without
serving the core workflow.

## Decision: server actions with Zod at the boundary

**Choice**: Server components read through query helpers; server actions validate `FormData` with Zod,
check role and tenant, mutate in a transaction, audit, then redirect.

**Rationale**: One less API layer, no client data fetching, and validation lives next to the mutation.
Errors return typed state to a shared client form wrapper.

**Rejected**: A separate REST API. Not needed for a server-rendered app and doubles the contract surface.

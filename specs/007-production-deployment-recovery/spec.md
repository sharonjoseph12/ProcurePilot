# Feature Specification: Production Deployment and Recovery

**Feature directory** `specs/007-production-deployment-recovery`

**Created** 2026-12-06

**Status** Draft

**Input** Continue ProcurePilot's roadmap by making the existing single-instance application deployable, monitored, and recoverable in production.

## User Scenarios & Testing

### User Story 1 - Launch and verify the production service (Priority P1)

An operator deploys a release over HTTPS. A buyer signs in and can resume procurement work after a service restart.

**Why this priority** Production users need reliable access to their workspace and records.

**Independent Test** Deploy an approved release to a production-equivalent environment, complete a buyer workflow, restart the service, then verify the saved records and uploaded document.

**Acceptance Scenarios**

1. **Given** a configured release and persistent storage, **When** an operator starts or restarts the service, **Then** it reports ready only after it can serve workspace data.
2. **Given** a buyer and a viewer in one workspace and a second workspace, **When** the buyer records a requirement and uploads a supplier document, **Then** the buyer can retrieve both after a restart, the viewer's write is denied, and the second workspace cannot access either record.
3. **Given** the public service URL, **When** a user visits and signs in, **Then** the authenticated session is served over HTTPS and the browser sends the session credential only over HTTPS.

### User Story 2 - Restore records and uploaded documents (Priority P1)

An operator recovers a workspace from a backup after loss of the application host.

**Why this priority** Procurement records and their source documents are needed to resume buying and reconcile orders.

**Independent Test** Back up representative workspace data, restore onto an isolated target, and compare stored records and uploaded documents with the backup's recorded contents.

**Acceptance Scenarios**

1. **Given** a completed backup, **When** the operator restores it onto an isolated target, **Then** record counts and relationships agree with the recorded backup contents, restored documents match their recorded contents, and a buyer can sign in and open a restored document.
2. **Given** a backup with a missing or damaged component, **When** the operator verifies it for recovery, **Then** verification fails, identifies the failed component, and leaves the live workspace available.
3. **Given** an interrupted backup attempt, **When** the operator reviews available recovery points, **Then** the interrupted attempt is shown as failed and the last verified backup is still available.

### User Story 3 - Detect service and backup failures (Priority P2)

An operator receives a signal when buyers cannot access the service or scheduled backups stop succeeding.

**Why this priority** Timely detection gives operators a chance to respond before an outage or missed recovery window grows.

**Independent Test** Simulate service unavailability and a missed backup in a production-equivalent environment and verify the operator's alerts.

**Acceptance Scenarios**

1. **Given** active monitoring, **When** the service fails its readiness check, **Then** the operator receives an alert identifying the affected service.
2. **Given** scheduled backups, **When** the latest successful backup becomes more than 24 hours old, **Then** the operator receives an alert identifying the missed backup window.
3. **Given** a readiness check from outside the application, **When** the service reports its status, **Then** the response contains readiness information without credentials or tenant records.

### Edge Cases

- If the release cannot start with its configured storage, it must report unhealthy and provide an operator-facing diagnostic.
- An empty workspace must remain empty after recovery. Backup verification applies to existing documents and records.
- If a document upload overlaps a backup, every document reference included in the recovery point must have matching file content available at restore.

## Requirements

### Functional Requirements

- **FR-001** The operator MUST be able to deploy an identified release at an HTTPS URL, confirm readiness, and restart it while preserving workspace records and uploaded documents.
- **FR-002** The service MUST enforce existing workspace isolation, role permissions, mutation auditing, and secure session transport in the deployed environment.
- **FR-003** The operator MUST be able to schedule daily backups that capture a consistent recovery point for workspace records and uploaded documents, with encrypted copies accessible after loss of the application host.
- **FR-004** The operator MUST be able to restore and verify a recovery point on an isolated target before making that recovery point available to users.
- **FR-005** An incomplete, damaged, or inconsistent backup MUST be identifiable as failed and MUST preserve the last verified recovery point.
- **FR-006** The operator MUST be alerted when readiness fails or the latest successful backup exceeds the recovery window. Readiness responses MUST omit tenant data and credentials.
- **FR-007** The operator MUST have a repeatable procedure for deploying, restarting, verifying, and recovering the service, including how to confirm persistence, inspect failures, and determine whether a recovery point passed verification.

### Key Entities

- **Deployment record** identifies the release and records when deployment and readiness checks completed.
- **Recovery point** records the backup time, record counts, document verification evidence, and the result of backup verification.
- **Restore drill record** identifies the recovery point, elapsed recovery time, and results of integrity and buyer access checks.

## Success Criteria

### Measurable Outcomes

- **SC-001** In a production-equivalent rehearsal, the buyer completes sign-in, requirement creation, and document retrieval over HTTPS. After one service restart, both saved items remain accessible and attempts to access either from a second workspace are denied.
- **SC-002** Daily backup scheduling keeps the latest successful recovery point no more than 24 hours old during a seven-day verification period.
- **SC-003** One operator completes an isolated restore drill within 60 minutes for a representative deployment dataset. Verification confirms matching counts for all backed-up record groups, valid relationships, and matching contents for every backed-up document.
- **SC-004** The operator receives the service-readiness alert within five minutes of a simulated failure and the stale-backup alert within five minutes of crossing the 24-hour threshold.
- **SC-005** An operator who did not write the deployment procedure completes a rehearsal deploy and locates a verified recovery point using the procedure without assistance.

## Assumptions

- The first production deployment uses the existing SQLite application on a single instance with persistent database and upload storage. PostgreSQL cutover, multi-instance hosting, and enterprise sign-in are outside this slice.
- Live deployment depends on an approved host, HTTPS hostname, credentials, an off-host backup destination, and an operator alert destination. The same checks can be rehearsed in a production-equivalent environment.
- The daily recovery window follows the current runbook. The 60-minute drill and five-minute alert thresholds are initial targets for this specification.

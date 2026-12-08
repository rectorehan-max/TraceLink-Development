# D-09 Architecture and Database Alignment

Baseline is the verified D-08 archive, SHA-256 `e0a9fb400f247b14396a92a31dba9656cb65b3f94af93ddbf602ecd0ce33e5c1`. See [verification](D09_VERIFICATION.md), the [requirements matrix](D09_REQUIREMENTS_TRACEABILITY.md), and the [diagram and integration checklist](D09_FRONTEND_AND_PAPER_CHECKLIST.md).

## Implementation boundary

Vite/React calls Express under `/api`, using bearer sessions with server-side token hashes and active-account checks. An ordinary platform USER can act in personal scope or in a workspace as OWNER, ADMIN or MEMBER. Workspace ADMIN and platform ADMIN are separate grants. SUPPORT triages tickets, while ADMIN and OPERATOR receive escalations addressed to their role. Internal health is shared by the three internal roles. Job inspection and platform access control have dedicated ADMIN gates. See `src/index.js`, `lib/accountSession.js`, `lib/scanAuthorization.js` and `routes/{admin,operations,support,logs}.js`.

The API and independent BullMQ worker use Prisma/PostgreSQL. The API prepares job and result data, uses compatible cache hits and publishes remaining work to Redis queue `url-scan`. The worker performs bounded HTTP(S) fetches, technical classification, extraction and optional deterministic evaluation, then persists outcomes. It advertises an expiring Redis heartbeat every 10 seconds with a 30-second lifetime. The API discovers workers with cursor SCAN, deduplicates health results and uses bounded probes. PostgreSQL/Redis are separate consistency domains. The enqueue failure handler marks affected results and job state, but cross-store atomicity and recovery after abrupt process loss require design work. See `routes/scan.js`, `queue/queue.js`, `worker.js` and `lib/scanOutcomes.js`.

Resend is an HTTPS transactional mail dependency for configured delivery. Email/reset and invitation behavior also has fixture transports. Reset tokens and invitation tokens are stored as hashes. The evaluator uses `mock/deterministic-v1+rubric-v1` and only runs for completed structural analysis with a target keyword. Claude, external AI availability, billable token use and provider costs belong in the planned view. The API and worker can send optional MongoDB logs independently. No application authorization depends on Mongo availability.

Railway (API and separate worker with managed data services) and Vercel (Vite web) are intended deployment targets. The baseline provides npm entry points and environment configuration, with no Railway/Vercel manifests or deployed topology evidence in the ZIP. The API uses permissive CORS and the frontend defaults to a loopback API. Deployment acceptance needs real origins, HTTPS, environment scoping, Redis/PostgreSQL/Mongo connectivity and separation of API/worker secrets and outbound access. Only the worker needs outbound target-site access. The URL guard performs HTTP(S), credential and public address checks per hop. Transport-level DNS binding and egress controls remain deferred.

## Relational model

Use `prisma/schema.prisma`, all 21 ordered SQL migrations and the disposable PostgreSQL schema export together. Prisma describes the client model. The SQL-only partial unique index and check constraint for assignments are part of the ERD annotations even when a Prisma schema diff omits them.

- Accounts retain durable business references across closure. Account sessions and reset tokens have user CASCADE relationships and unique token hashes. Soft deletion deidentifies account fields, revokes credentials and releases work in a transaction. ADMIN account restoration is distinct from workspace restoration. Deleted accounts are terminal. Ownership/active work and last-admin checks belong to service logic where applicable.
- Workspaces join users through a composite membership key. The role and the four workspace-level member action flags govern submit, refresh, review and export. Workspace creation and transfer maintain the owner role in application transactions. Workspace-bound batches RESTRICT direct workspace deletion. The explicit delete flow validates the name, other memberships and active jobs before deleting batches and then the workspace.
- The scan graph is batch → URLs and jobs → results → page analysis → AI evaluation. Analysis and evaluation links are unique. Job retry ancestry and URL duplicate ancestry SET NULL on parent removal. Review and assignment history belong to the scan result and cascade with it. Actor references restrict physical removal. The composite completion FK ties a completed assignment to the exact result and assignee's manual review. SQL allows one OPEN assignment per result and checks resolution fields by status.
- Cache entries have a unique scope key and URL fingerprint pair, plus a unique source result and scope/status/expiry indexes. Workspaces or personal owners supply scope. Keyword and evaluator compatibility also affect reuse. Stale marking persists expiry/state and attribution, while selective revalidation creates a successor scan. Review decisions do not rewrite original automated results.
- Support tickets use nullable workspace, assignee and escalation fields. Workspace deletion SET NULL retains the ticket. User attribution uses RESTRICT links. Escalation index covers receiving role and status. Lifecycle-locked writes guard assignment, handoff and resolution.

## NoSQL model

All collections have a date timestamp and `timestamp_ttl` index. Current code defaults to 90 days and requests changes via `collMod` on index conflict. Treat that as existing runtime behavior pending policy confirmation. MongoDB is optional and best-effort. The logger uses application allowlists and metadata sanitization, strips URL query/fragment text, and stores identifiers as strings. IDs are logical references. No database-enforced FK or Mongo collection validator is installed by the logger.

| Collection | Required inputs | Secondary indexes | Example events |
| --- | --- | --- | --- |
| system_events | event_type, severity, source_service | event_type + descending timestamp | service start, unhandled error, email queued/mock/failure, permission settings |
| processing_events | event_type, scan_job_id, status | scan_job_id + descending timestamp | queue success/failure, retry, check outcome, cache hit, terminal job |
| security_events | event_type, severity, status | actor_user_id + descending timestamp, event_type + descending timestamp | login/session, lifecycle, invitation, export, escalation |
| ai_operation_events | provider, model, request_status | scan_result_id + descending timestamp | mock attempt outcome and latency. Usage/cost fields are optional numbers |

## Findings and disposition

| Finding | D-09 disposition |
| --- | --- |
| Figures 10–13 and 27 depict a live external AI actor. Resend is missing from the context diagram. | Paper correction. Draw the mock inside the worker and label Claude planned. Show configured Resend integration at the API boundary. |
| Figure 14 and earlier MySQL artifacts predate current PostgreSQL relationships. | Paper correction. Redraw from the verified relational catalog and annotate SQL-only constraints and authorization responsibilities. |
| FR-1.1 calls for confirmation and Terms acceptance. SignIn.jsx checks confirmation, strength and Terms/Privacy acknowledgement. The registration API validates name, email and password length. | Requirements and release gap. Document the current API and verify the UI contract. Authoritative consent wording, versioning and retention require a product/legal decision. |
| FR-2.3 includes notifications to both parties after ownership transfer. | Implemented. Transfer emits a security event and calls the configured mail transport for both parties after commit. Verify provider delivery separately. |
| FR-6.4 specifies five-minute cache matching. The existing cache default is configurable and D-08 documents 168 hours. | D-10 freshness comparison and product decision. Preserve configuration and make the observed value explicit. |
| FR-8.6 mentions blocking actions on integrity failures. `GET /admin/integrity` is a diagnostic. | Requirements gap. Explain the distinction between integrity reporting and transaction/DB guardrails. An administrative workflow policy needs a defined scope. |
| FR-8.7 includes live AI availability, usage and cost. | Planned provider-dependent capability. Queue and worker health have implementation evidence. |
| DNS binding and egress, queue atomicity, lifecycle lock contention and Analytics aggregation | Carry into D-10 or later architecture work. Scope and benchmark separately. |

D-09 proposes documentation changes and verification evidence. No runtime backend change was warranted by the verified D-08 decisions. The gaps above have product, frontend, deployment or architecture dependencies. The paper, original requirements and earlier milestone records are retained as evidence. Amiel owns backend and documentation alignment, Kristoff owns frontend integration, and Kurt owns acceptance.

## Decision register

| ADR | Proposed decision |
| --- | --- |
| 072 | Base the implemented diagrams on the verified D-08 archive and label planned paths in place. Preserve original diagrams and captions as review evidence. |
| 073 | Derive the ERD from Prisma, all migration SQL and PostgreSQL catalog evidence. Show SQL-only invariants, delete behavior and logical versus physical links. |
| 074 | Document MongoDB as optional operational evidence and describe the existing TTL behavior pending retention approval. |
| 075 | Keep separate platform role, workspace role and personal/workspace data scope labels in the use cases and frontend. |
| 076 | Carry forward D-08 ADRs 063–071 and their release gates. Defer transport, cross-store consistency, contention and aggregation designs to D-10 or later. |

# TraceLink backend roles plan

Status: proposal for team review. Prepared 2026-11-24 against branch `20261122_Amiel_Backend-LocalVerification`.

Update 2026-11-26: Phase 1 items 1-2 and the health permission row are done in branches `20261124_Amiel_InternalRoles-Authorization` and `20261124_Amiel_InternalRoles-HealthAccess` (`InternalRole` enum with `ADMIN` and `OPERATOR`, `requireInternalRole`, `/operations/health` open to SUPPORT, ADMIN and OPERATOR). The frontend sidebar and demo accounts follow these roles. Phases 2-5 are not started.

## Why this is needed

The paper defines five human actors and gives each its own use cases. The backend currently has one internal role, so three of those actors cannot be told apart or given separate permissions.

Sources used:

- Final Paper 3 (`TraceLink Final Paper 3 (1).docx`): fully dressed use cases UC-01 to UC-07 and the backlog role table.
- The seven activity diagrams shared on 2026-11-24.
- `TraceLink_User_Stories_Final.xlsx`, "All User Stories" sheet.

Two source caveats:

- The spreadsheet uses different story IDs from the paper (US-8.x, US-8A.x, US-11.x, US-12.x versus US-ADM, US-SUP, US-OPS). The team should align them.
- In the spreadsheet, most internal-actor stories are marked "New - proposed" with priority "TBD". Only US-6.3 and US-8.1 to US-8.3 are "Retained", and US-8.1 is the only "Must Have". This plan treats the stories quoted in the paper as the priority.

## Actors and their use cases (from the paper)

| Actor | Use cases | Backend today |
| --- | --- | --- |
| SEO Specialist | UC-01, UC-02, UC-03, UC-05 | Regular account (`internalRole = USER`) |
| Workspace Owner / Team Administrator | UC-01, UC-03, UC-05, UC-06 | Regular account; ownership is a workspace role (`OWNER`) |
| System Administrator | UC-01, UC-04, UC-07 | No role. Nearest is `SUPPORT` |
| Operations / Support Staff | UC-01, UC-07 | `SUPPORT` |
| Project Team / Platform Operator | UC-01, UC-07 | No role. Nearest is `SUPPORT` |

UC-07 states that "internal roles are separated so support, administration, and platform operations are performed only by authorized personnel", and its activity diagram checks "Is the task permitted for the assigned role?" for each task.

SEO Specialist and Workspace Owner do not need new platform roles: the paper describes the Owner through workspace management, and the backend already models ownership per workspace.

## What exists today

- `User.internalRole` enum: `USER`, `SUPPORT`.
- `requireSupport` (in `src/lib/accountSession.js`) guards four routes: `GET /support/queue`, `PATCH /support/queue/:id/assignment`, `PATCH /support/queue/:id/resolution`, `GET /operations/health`.
- `/auth/me` returns `internalRole` (added in this branch's frontend work).
- No activity or audit log table. No worker heartbeat. Job inspection, retry and diagnostics are limited to the caller's own and shared-workspace jobs.

## Proposed changes

### Phase 1: role model and authorization (foundation)

1. Extend the enum: `InternalRole { USER, SUPPORT, ADMIN, OPERATOR }`.
   - `SUPPORT` keeps its meaning (Operations / Support Staff), so existing data and routes keep working.
   - `ADMIN` = System Administrator, `OPERATOR` = Project Team / Platform Operator.
   - Migration only adds enum values; no data rewrite.
2. Replace `requireSupport` with `requireInternalRole(...roles)` and record denials (see Phase 2). Keep `requireSupport` as an alias of `requireInternalRole("SUPPORT")` during transition.
3. Return `internalRole` from `/auth/me`, register, login and profile responses (already done in this branch).
4. Provisioning stays outside the public API at first (the current guide sets roles with SQL). US-8.1 (manage user accounts and roles) moves it into the admin API in Phase 3.

Proposed route permissions for existing internal routes. The paper does not give a full matrix, so each row needs team confirmation:

| Route | SUPPORT | ADMIN | OPERATOR | Evidence |
| --- | --- | --- | --- | --- |
| Support queue: list, assign, resolve | Yes | Escalations only | No | UC-07 step 4 (escalation goes to the receiving role); US-SUP-08, US-SUP-10 |
| `GET /operations/health` | Yes | Yes | Yes | US-SUP-07 (service status), US-8.3 / US-8A.08 (admin monitoring), US-OPS-01, US-OPS-02 |

### Phase 2: activity log (needed by almost every flow)

Every internal activity diagram ends with a recording step: UC-04 "Records the inspection action for traceability", UC-07 "Records the action or event for traceability", and denials "records the attempt". UC-02's report export also "records the export action". None of this can be built without a log.

Proposed table `activity_log`:

- `id`, `created_at`
- `actor_user_id` (nullable for failed sign-ins), `actor_internal_role`
- `action` (for example `auth.login_failed`, `access.denied`, `job.inspected`, `job.retried`, `ticket.escalated`, `report.exported`)
- `target_type`, `target_id`
- `outcome` (`allowed`, `denied`, `failed`)
- `details` (JSON, no secrets or page content)

Write points: failed and successful sign-ins, `requireInternalRole` denials, every Phase 3 to 5 action, and report export (closes the UC-02 gap).

### Phase 3: System Administrator (UC-04 and UC-07 admin tasks)

UC-04 Inspect Scan Jobs, from its fully dressed table and activity diagram:

| Endpoint (ADMIN) | Purpose | Evidence |
| --- | --- | --- |
| `GET /admin/jobs?status=&search=&page=` | Search and select any scan job, platform-wide | UC-04 step 2; US-8A.06 |
| `GET /admin/jobs/:id` | Job status, failed URLs by type, cache state per result (fresh, stale, failed, unsuitable), queue and worker health | UC-04 steps 2-3; activity diagram "Displays the job status, failed URLs, worker and queue health, and cache state" |
| `POST /admin/jobs/:id/retry` | Retry an eligible failed job (reuses existing retry logic without the ownership filter) | UC-04 step 4; US-8A.07 |
| `POST /admin/results/:id/refresh` | Revalidate a stale or failed result, bypassing the cache; previous failure kept as history | UC-04 step 4 "Refresh Stale Results". New worker path needed |

UC-07 admin tasks:

| Endpoint (ADMIN) | Purpose | Evidence |
| --- | --- | --- |
| `GET /admin/users`, `PATCH /admin/users/:id` (status, internal role) | View and manage platform accounts and roles | US-ADM-01; US-8.1 (Must Have) |
| `GET /admin/activity-logs?type=&actor=&from=&to=&q=` | Searchable system and activity logs | US-ADM-05; US-8.2; UC-07 diagram "filters logs by keyword" |
| `GET /admin/security-events` (log filtered to auth events) | Repeated access failures | US-ADM-11; US-8A.01 |
| `DELETE /admin/users/:id/sessions` | Revoke compromised sessions (`AccountSession` already supports this) | US-8A.02; UC-07 diagram "revokes a session" |
| `POST /admin/integrity-checks`, `GET /admin/integrity-checks/:id` | Run and review stored-data integrity checks | US-ADM-09; US-6.3; US-8A.11 |

Integrity checks need definitions from the team. Candidates the schema allows: results without a URL or job, jobs stuck in PROCESSING past a threshold, completed jobs whose stored counts differ from their results, analyses without a result.

### Phase 4: Operations / Support Staff

| Change (SUPPORT) | Purpose | Evidence |
| --- | --- | --- |
| Ticket escalation: `escalated_to_role`, `escalation_note`, `escalated_at`; `PATCH /support/queue/:id/escalation` | Escalate a verified incident to an admin or operator; escalation grants no extra permission to the sender | US-SUP-08; US-11.07; UC-07 step 4 |
| Keep resolve and assign as today | Close resolved cases | US-SUP-10; US-11.08 |
| Health read access (already allowed) | Check service status before treating an issue as individual | US-SUP-07 |

Other US-11.x stories (categories, notes, reopen, incidents) are "New - proposed / TBD" in the spreadsheet and are not in the paper. Leave them out until prioritized.

### Phase 5: Project Team / Platform Operator

| Change (OPERATOR) | Purpose | Evidence |
| --- | --- | --- |
| Queue depth: already in `/operations/health` (`waiting`, `active`, `delayed`, `failed`) | Identify backlogs | US-OPS-01 |
| Worker heartbeat: worker writes a timestamp to Redis every N seconds; health reports workers seen recently | Detect unavailable workers | US-OPS-02. Also listed as open in the 2026-11-22 backend handoff |
| AI service availability: count evaluation `COMPLETED` and `FAILED` over a window, report last failure | Tell provider outages from TraceLink failures | US-OPS-05. Meaningful once a live evaluator replaces the mock |

US-12.x metrics stories (throughput, error-rate trends, cache hit rate, AI cost) are "New - proposed / TBD" and not in the paper. They would also be the evidence-based home for the "Analytics" screen, if the team wants it, as an operator view.

### Phase 6: frontend follow-up (after Phases 1-2)

- Sidebar per actor, from the use case table above. Internal actors see UC-01 plus their UC-04 and UC-07 screens, not the SEO workflow.
- Admin screens for Phase 3, escalation in the support queue, operator health additions.
- Demo sign-in accounts updated to `ADMIN` and `OPERATOR` (`tracelink-api/scripts/seed-demo-actors.js`).

## Testing

For each new or changed route: the allowed role succeeds; each other internal role and a regular user get 403; an unauthenticated request gets 401; and every allowed or denied action writes the expected `activity_log` row. Extend the existing local suites described in `BACKEND_LOCAL_TEST.md`.

## Decisions needed from the team

1. Confirm the permission matrix in Phase 1, especially whether ADMIN can act on the support queue or only on escalations.
2. Can a person hold more than one internal role? The paper lists roles separately; one enum value per user is simpler.
3. Should Workspace Owners be blocked from uploading scans? UC-02 lists only the SEO Specialist, but the backend allows any account today.
4. Define the integrity checks for US-ADM-09.
5. Retention period for `activity_log`.
6. Which spreadsheet "New - proposed" stories, if any, enter scope, and the final story ID scheme.

## Suggested order

Phase 1 and Phase 2 first, since every later phase depends on roles and logging. Then Phase 3 (UC-04 is a full use case with an activity diagram and no implementation), then Phases 4 and 5, then Phase 6.

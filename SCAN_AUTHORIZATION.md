# TraceLink D-03 · Scan Authorization

Decision and evidence record, revision 1.0 · 2026-12-08 · Amiel, backend. Kristoff owns the UI handoff below.

## Baseline and scope

The isolated checkout was extracted from the workspace copy of `TraceLink-20261208_Amiel_Discrepancy02-AccountLifecycle.zip`. The copy has 343,473 bytes, 125 ZIP entries, a clean ZIP CRC check, and SHA-256 `5721932e9ddb8d159e7c7c3ff1cc22c56973b6f8c4a7384b926591466fd5cf4d`. All 125 files matched the prior local D-02 checkout byte for byte. The prior chat recorded the same filename, entry count and rounded size for the uploaded checkpoint. The remote attachment was unavailable for an independent hash comparison. This record builds on [D-01 transactional email](TRANSACTIONAL_EMAIL_SETUP.md), [D-02 account lifecycle](ACCOUNT_LIFECYCLE.md), and the [cumulative changelog](CHANGELOG.md). Those records describe their own acceptance evidence.

D-03 applies hybrid role, attribute and relationship authorization. The platform role controls access to SEO routes. Workspace roles and ownership relationships control which records and actions are available. Account and workspace lifecycle state further constrain writes. Platform and workspace `ADMIN` are distinct roles.

## Effective role and action matrix

Every column assumes a valid session for an active account. Personal actions require the caller's personal ownership. Workspace actions require current membership for the specified resource's workspace. Workspace OWNER, ADMIN and MEMBER columns assume platform `USER`.

| Action | Personal USER | OWNER | Workspace ADMIN | MEMBER | Platform ADMIN | OPERATOR | SUPPORT |
|---|---|---|---|---|---|---|---|
| Upload, start, retry | Own | Yes | Yes | Yes | 403 | 403 | 403 |
| Saved batches, job history, progress, SEO diagnostics | Own | Yes | Yes | Yes | 403 | 403 | 403 |
| Result list/detail, CSV/XLSX export, review history | Own | Yes | Yes | Yes | 403 | 403 | 403 |
| Submit a manual review | Own | Yes | Yes | Yes | 403 | 403 | 403 |
| List cache or mark scoped entries stale | Own | Yes | Yes | Yes | 403 | 403 | 403 |
| Read own review assignments in current workspaces | N/A | Yes | Yes | Yes | 403 | 403 | 403 |
| Create, replace or remove a workspace review assignment | N/A | Yes | Yes | 403 | 403 | 403 | 403 |
| Create a workspace | Yes | Yes | Yes | Yes | 403 | 403 | 403 |
| Internal job listing and job diagnostics | 403 | 403 | 403 | 403 | Yes | 403 | 403 |

Assignment targets must belong to that workspace and have completed URL processing. Assignees must be active SEO members. Personal job scope preserves the D-02 condition that the account uploaded the personal batch and initiated the job. Ordinary SEO history, cache, review history and exports stay visible in authorized archived workspaces. Archived writes return 409 for a caller with the required role and scope. Workspaces with a queued or processing scan must drain before archive succeeds.

Existing internal account management and integrity endpoints retain the platform ADMIN guard. Existing operations health, log visibility, support queues and escalations keep their existing role-specific guards. Existing workspace administration routes retain their owner/member checks, so a role change does not strand a legacy owner who must transfer ownership. Scan permissions remain governed by the table above even if an internal account retains a legacy membership.

## Implementation paths and before/after flow

Paths below are relative to `tracelink-api`. D-02 line numbers refer to the input archive. D-03 line numbers refer to this checkpoint.

| Area | D-02 flow | D-03 flow |
|---|---|---|
| Authentication and policy | `src/lib/accountSession.js:14` resolved an active bearer account. Scan routes usually stopped at authentication plus resource lookup. | `src/lib/scanAuthorization.js:12–76` adds a deny-by-default SEO gate, scoped Prisma predicates and workspace action checks. The D-02 session middleware still runs first. |
| Upload and saved batches | `src/routes/batches.js:18,92,177` parsed uploads, looked up membership and archive status in the upload transaction, and built a separate saved-batch scope filter. | `src/routes/batches.js:20,92,169` gates before multipart parsing, then checks account, session, role, membership and archive state in the D-02 transaction before inserting. Saved batches use `batchScope`. Existing file formats, normalization, row classification and duplicate links carry forward. |
| Scan start and retry | `src/routes/scan.js:171,198` used the D-02 lock for job insertion. Retry checked failure state and archive status before the write transaction and also rechecked scope in the transaction. | `src/routes/scan.js:160,184` rechecks role, session and scope under the same lock as membership removal, role changes and archive. Retry locks the batch row and checks the current source state and existing retry inside the transaction. |
| History, user diagnostics, results and exports | `src/routes/scan.js:239,299,370,431,455,578` applied personal/workspace job filters with no platform SEO guard. | `src/routes/scan.js:214,274,345,406,430,567` gates all ordinary paths and uses a shared job predicate. CSV and XLSX keep their filters, MIME types and attachment names. Internal routes at lines 359 and 398 keep the explicit ADMIN guard and aggregate diagnostics. |
| Reviews | `src/routes/scan.js:519–573` scoped the result in middleware and created a review later, with no archived-workspace check. | `src/routes/scan.js:494–560` uses the shared job scope on both paths and checks scope, archive state and the result's processing state in the write transaction. Reviews still append a separate record. |
| Cache | `src/routes/cache.js:25,61,150` resolved read scope, then selected and updated fresh rows in separate calls. Archive state did not constrain invalidation. | `src/routes/cache.js:27,54,148` uses shared scope checks, scopes pagination cursors, selects authorized fresh rows and checks archive state before updating in one transaction. `src/lib/scanCache.js:165` skips automatic cache refresh for legacy in-flight outcomes in an archived workspace. |
| Workspace state and members | `src/routes/workspaces.js:192,203,246` changed member roles or removed members outside the lifecycle lock. Archive could succeed during a scan. | `src/routes/workspaces.js:191–222,260–299` serializes membership changes with scan writes and rechecks active ownership. Archive refuses queued or processing scans using the same lock. Creation at line 45 is restricted to SEO users. |
| Assignments | `src/routes/workspaces.js:371–436` checked assignments in middleware, rechecked assignment creation in a transaction and deleted assignments separately. | `src/routes/workspaces.js:398–475` checks the manager, workspace, result and assignee as applicable in the same write transaction. The assignment list includes only the caller's assignments in current memberships. |

### Write ordering and side effects

1. Authenticate the bearer session and apply the platform gate before ordinary resource lookup. Validate input outside the transaction where practical.
2. Acquire the existing PostgreSQL transaction advisory lock `(1845087321, 2)` in `src/lib/accountLifecycle.js:10`. Lock the actor row and re-read active account, unexpired session and current platform role. Account archival, platform role updates, workspace archive, transfer, invite acceptance and membership mutations use the same advisory lock. The upload retains its 30-second transaction timeout.
3. Resolve scope using the database. Workspace ID lookups use a composite membership key. Job and result scopes follow the batch relationship. Apply the workspace action and status rules only after a matching scope is established. Retry takes the existing batch-row lock after the lifecycle and actor locks.
4. Write and commit while holding the locks. A removal committed first makes the scan return 404 with no new job or queue task. If a scan commits first, the submission remains valid. A subsequently removed member loses API access to the workspace history, and existing authorized members can still see the job.
5. After commit, `submitScan` reuses eligible cached outcomes for a normal start and enqueues remaining URLs. Retry checks URLs again. An enqueue error marks the job failed and returns 503 with its ID. Repeated authorized retries return the same retry job when already created. The D-02 worker serializes completion on the batch row, and the archive check sees the committed QUEUED/PROCESSING job until completion. A legacy job already active in an archived workspace can finish recording results while the cache remains unchanged.

The advisory lock is global. Database write contention can affect unrelated workspaces, especially during large uploads. Scanning and export generation run outside that lock. The database transaction and Redis enqueue are separate effects and preserve the existing crash window after commit. The API makes its read authorization decision from current request/session and scope queries. A response already authorized and in progress can complete while access is revoked.

### Data structures, cost and alternatives

- Platform role equality and checks over at most three workspace roles have fixed cost. The Prisma predicate objects express scope in SQL instead of loading membership lists into application memory. Indexed point lookups normally traverse a B-tree in logarithmic time plus matching-row work. Join plans, history counts, sorting and filtered exports depend on cardinalities and selectivity. The measured lookup below covers one authorization lookup.
- Cache invalidation deduplicates at most 200 submitted IDs with a JavaScript `Set`. Local processing has expected O(k) time and O(k) space for k submitted IDs. Upload row normalization and duplicate tracking continue to use the existing maps and scale with the number of parsed rows and total URL text length. Archive and job locking use existing primary, foreign-key lookup and scan-status indexes. D-03 adds no schema changes, migrations, dependencies or permission cache.
- Platform RBAC alone would give a role the same rights across resources. Relationship checks alone would let internal staff with old memberships use SEO routes. Attributes alone would distribute action and role policy across route handlers. The approved hybrid applies each where useful and retains separate platform and workspace role fields.
- A Redis permission cache or token-embedded authorization would require revocation and invalidation rules. Database-backed checks reuse D-02’s revocation mechanism. A policy engine and per-workspace lock design were considered conceptually. The existing lock was adopted because transfers, account lifecycle and workspace transitions already coordinate through it. These alternatives were discussed and were never benchmarked.

## API contract and examples

All paths below are relative to `/api` and take `Authorization: Bearer <session>`. Success payloads keep the existing field names. Invalid IDs or bodies generally produce 400. Missing, revoked and inactive sessions produce 401. Platform role denials return `403 {"error":"SEO user access required"}` before scoped lookup. Scoped missing and out-of-scope IDs share 404. Assignments by regular workspace members get 403 at the workspace role check. A valid write to an accessible archived workspace returns 409 with a read-only error. For invalid review or assignment bodies, validation can produce 400 before the scoped write check.

| Request | Success | Notes |
|---|---|---|
| `POST /batches` with multipart `file`, optional `workspaceId` and `targetKeyword` | 201, `batchId`, workspace and URL counts | Omit `workspaceId` for Personal. |
| `GET /batches/saved` | 200, `{batches}` | Scoped, unscanned and with eligible rows. |
| `POST /batches/42/scan` | 202, `{jobId,batchId,totalUrls,status}` | 400 when no eligible URLs. Queue failure returns 503 with `jobId`. |
| `POST /jobs/51/retry` | 202 or 200, same submission fields plus `retryOfJobId` | 200 returns an existing retry. Source must be failed. |
| `GET /jobs`, `GET /jobs/51`, `GET /jobs/51/diagnostics` | 200 | List pagination, progress and aggregate diagnostics respectively. |
| `GET /jobs/51/results`, `GET /jobs/51/export?format=xlsx` | 200, results JSON or downloadable report | Existing filters and CSV/XLSX choices. |
| `GET /results/18`, `GET /results/18/reviews` | 200 | Result detail and review history. A pending result’s review history responds 409. |
| `POST /results/18/reviews` with `{"decision":"CONFIRMED","reason":"Checked manually"}` | 201, manual review record | Overrides use `decision: OVERRIDDEN` and an allowed `overrideStatus`. |
| `GET /cache?workspaceId=7&state=all` | 200, records, counts and cursor | Omit `workspaceId` for Personal. Foreign or nonexistent cursor returns 404. |
| `POST /cache/stale` with `{"recordIds":[9,11]}` | 200, `{updated}` | Ignores out-of-scope and already-stale IDs. If no fresh records match, returns 404. If any matching fresh entry is archived, returns 409 and changes none in the request. |
| `PUT /workspaces/7/results/18/assignment` with `{"assigneeId":31}` | 200, `{assignment}` | Result belongs to workspace 7 and assignee is an active SEO member. |
| `DELETE /workspaces/7/results/18/assignment` | 204 | 404 if no assignment exists. |
| `GET /review-assignments` | 200, `{assignments}` | Scoped to caller and current member workspaces. |
| `GET /admin/jobs`, `GET /admin/jobs/51/diagnostics` | 200 for platform ADMIN | Existing aggregate inspection. |
| `POST /workspaces/7/archive` | 200, workspace | 409 while queued or processing scan work exists. |

Example scoped upload and submission in PowerShell. Substitute the batch ID from the upload response.

```powershell
curl.exe -H "Authorization: Bearer $env:TRACE_TOKEN" -F "file=@batch.csv" -F "workspaceId=7" http://127.0.0.1:3000/api/batches
curl.exe -X POST -H "Authorization: Bearer $env:TRACE_TOKEN" http://127.0.0.1:3000/api/batches/42/scan
curl.exe -H "Authorization: Bearer $env:TRACE_TOKEN" "http://127.0.0.1:3000/api/jobs/51/export?format=csv" -o report.csv
```

## Requirements, UCFD, UCD and paper revisions

Cross-reference the paper's fully dressed use cases and Appendix E granular use cases. The SRS identifiers below are those cited in the D-02 implementation comments. Where the paper describes additional internal capabilities, retain them as staged requirements.

| Reference | D-03 evidence and document revision |
|---|---|
| UC-02 Manage Batch URLs · US-SEO-05/08 · SRS FR-4.1 | Upload, save and scan use the platform `USER` gate and personal/workspace scope. In the UCFD actors and preconditions, include SEO users holding an owner, administrator or member role. Show the 401/403/404/409 branches before batch persistence and queueing. |
| UC-03 Monitor Scan Jobs · US-SEO-12 | Job history, progress and ordinary diagnostics use the same personal/workspace relationships as scan submission. In the UCFD add scoped historical read access after archive and loss of access after membership removal. |
| UC-04 Inspect Scan Jobs | Retain platform ADMIN as the internal inspection actor. Show implemented read-only job listing and diagnostics in the UCFD. Place administrator revalidation and wider per-URL cache inspection in the D-04 remaining work. |
| UC-05 Review Scan Results and Reports · US-SEO-14/15 | Ordinary results, detailed reads and exports are available to authorized SEO users. The fully dressed table lists System Administrator among UC-05 actors. Revise that entry to show the explicit UC-04 inspection path. Add manual review and export checks, archived history visibility and the 409 for review mutations. |
| UC-06 Manage Workspace · SRS FR-2.3/2.4/2.6 | Document roles per workspace, the member-default rule for SEO actions, current-membership revocation, owner/admin assignment rules and the scan-drain prerequisite for archive. The granular use-case material lists internal actors for workspace management. Describe product workspace creation as an SEO capability and document any legacy memberships separately. D-07 owns configurable permissions. |
| Granular UCD, architecture and SRS matrix | Model SEO Specialist as the platform actor and workspace Owner/Admin/Member as context on shared resources. Isolate Administrator diagnostics and existing support/operations actions. Add the platform-role × workspace-role × resource-state matrix to the SRS. Show Express routes calling the policy module and Prisma/PostgreSQL, with Redis enqueue after commit. ERD relationships and schema carry forward. Add the direct API and concurrency cases to the verification appendix. |

## Local verification evidence

Windows, Node 24.20.0, Prisma 5.22.0 and PostgreSQL 16.16. Each suite used a fresh loopback database, with all 18 migrations applied. Mail was simulated for D-01 and D-02. D-03 used a queue double and synthetic outcomes. No worker contacted a website or AI provider.

| Suite | Observed result | Coverage |
|---|---|---|
| `test/scan-authorization.test.js` | 8 passed, 0 failed, including the parent test and 7 named subtests. Node reported 7,382.4 ms for the final run. | Internal role denial across 18 ordinary method/path pairs per role, ADMIN-only diagnostics, support guard, personal and workspace isolation, every workspace role starting scans, saved batches, CSV/XLSX, reviews and assignments, queue rejection and concurrent retry deduplication, archive/restore and mixed cache atomicity, cross-scope cursors, archived account denial, legacy in-flight completion and both orderings of removal vs submission. |
| `test/account-lifecycle.test.js` | 1 passed, 0 failed. Node reported 6,400.1 ms. | Unmodified D-02 regression exercises lifecycle, account/session and assignment behavior, ownership protections and concurrency. |
| `test/transactional-email.test.js` | 1 passed, 0 failed. Node reported 8,547.1 ms. | Unmodified D-01 regression exercises simulated Resend delivery, reset and invitation flow, and provider failure handling. |

In the removal-first test, a PostgreSQL row lock makes the removal request hold the lifecycle advisory lock before the scan request is launched. The result is a successful removal, scan 404, zero jobs for the batch and no new queue tasks. In the submit-first test, the queue callback pauses the scan request after commit. Removal completes while submission is still returning. The scan responds 202 with one task, while the removed member's subsequent history request returns 404. The baseline gaps and alternative designs above are source inspections and design analysis.

### Reproduction

From `tracelink-api`, install the dependencies from the lockfile and use freshly created disposable PostgreSQL databases on loopback. Replace the example connection username/port with the local test instance. Never use shared or production data for these tests.

```powershell
npm ci
$env:TRACELINK_LIVE_TEST = '0'
$env:DATABASE_URL = 'postgresql://postgres@127.0.0.1:55484/tracelink_d03_test'
npx prisma generate
npx prisma migrate deploy
node --test test/scan-authorization.test.js

$env:DATABASE_URL = 'postgresql://postgres@127.0.0.1:55484/tracelink_d02_test_d03'
npx prisma migrate deploy
node --test test/account-lifecycle.test.js

$env:DATABASE_URL = 'postgresql://postgres@127.0.0.1:55484/tracelink_d01_test_d03'
npx prisma migrate deploy
node --test test/transactional-email.test.js
```

For the lookup plan, point `DATABASE_URL` at the disposable D-03 database after the suite and run `psql -X -v ON_ERROR_STOP=1 -d "$env:DATABASE_URL" -f test/scan-authorization-plan.sql`. The script adds 20,000 synthetic membership rows in a rolled-back transaction. At 20,005 total rows, a representative workspace/user lookup joined to workspace status used `workspace_member_user_id_idx` with a workspace-ID filter, and `workspace_pkey` for the workspace lookup. It returned one row, with five shared buffer hits, 0.325 ms planning and 0.053 ms execution. The measurements are for one local SQL plan. Full API latency, end-to-end scanning, production plans, sustained contention and live Redis delivery remain unmeasured.

## Kristoff’s UI handoff

- Use the authenticated platform role in routing, including deep links into New Scan, Scan History, Scan Results, Reports, Manual Review and Fresh Links. Keep the internal admin job views on the `/admin/jobs` API calls in `tracelink-web/src/services/api.js`. Allow active SEO members to upload and start in current active workspaces even when they lack management privileges.
- Use workspace status to disable upload, scan, retry, review submission, mark-stale and assignment controls for archived workspaces. Keep historical result, review, cache and export views reachable. Display the server's 409 when archiving a workspace with a running scan. Reload the workspace options on a scoped 404 after membership changes.
- Only show assignment controls to workspace OWNER/ADMIN. An assignee can become ineligible before submission. Handle the response with a refreshed member list. Show the archived state on retained assignments.
- Preserve the D-02 password-confirmation and account-closure copy follow-ups documented in [ACCOUNT_LIFECYCLE.md](ACCOUNT_LIFECYCLE.md). Browser acceptance and patching these screens belong to the UI handoff.

## Remaining work and revision history

D-04 owns internal revalidation. D-07 owns configurable workspace member permissions. Legacy assignment rows can remain after a workspace membership removal and are filtered from the former member's list while membership is absent. Membership administration and invitation UI remain D-02/D-07 integration points. Future capacity evaluation should measure lifecycle lock contention and the database-to-queue crash window if production reliability requirements warrant an outbox.

| Revision | Change |
|---|---|
| 1.0 · 2026-12-08 | Recorded baseline, implemented policy and transaction flow, paper traceability, API and UI handoff, final direct API tests, regression results and synthetic query plan. |

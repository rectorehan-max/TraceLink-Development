# TraceLink D-06 — Review Assignment Lifecycle

**Handoff** · Amiel Chavez owns the backend milestone. Kristoff owns frontend integration. The cumulative starting checkpoint is D-05, SHA-256 `941bf2640c843410c499bbb207579b42f6cdc2150a2877f338ea989ae5b72dea`.

An assignment belongs to one stored scan result. An active SEO account with current workspace access may submit a manual review under D-03. When that reviewer is the assignee of the open task, the valid confirmation or override and its assignment completion commit together. Other authorized reviews still participate in D-05 status resolution. Assignments grant zero extra permissions.

## State transitions

| Trigger | Prior state | Outcome |
| --- | --- | --- |
| Manager assigns an eligible reviewer | No assignment, or latest cancelled | New `OPEN` row |
| Manager assigns the same reviewer again | `OPEN` | Returns the same row and timestamps |
| Manager replaces the reviewer | `OPEN` | Old row becomes `CANCELLED / REASSIGNED` and a new row becomes `OPEN` in one transaction |
| Current assignee submits valid confirmation or override | `OPEN` | `COMPLETED` with the exact review ID, reviewer and review timestamp |
| Another authorized reviewer submits or anyone submits another valid review after resolution | Any | A new D-05 review is appended and the assignment stays in its current state |
| Manager cancels | `OPEN` | `CANCELLED / CANCELLED_BY_MANAGER` |
| Manager repeats cancel | Latest `CANCELLED` | HTTP 204, original cancellation stays recorded |
| Manager assigns after completion | Latest `COMPLETED` | A different assignee opens a new round. Same assignee returns the completed row unless `restart: true` is supplied |
| Member is removed | `OPEN` in that workspace | `CANCELLED / MEMBER_REMOVED` |
| Assignee loses active SEO eligibility | `OPEN` across workspaces | `CANCELLED / ASSIGNEE_INELIGIBLE` in the same account transaction |
| Workspace archive or restore | Any | Open work pauses while archived and becomes actionable on restore if still open |
| Workspace role change among owner, admin and member | Any | Review eligibility continues. Management permissions follow the new role |

A new row always represents a new round. Terminal history survives subsequent routing, role changes, removal and de-identified account closure. Re-adding a member or restoring an account leaves terminal assignments resolved. Workspace archive blocks assignment and review mutations by workspace users. System cleanup may cancel newly ineligible assignees in archived workspaces so restoration cannot reactivate those tasks. The existing explicitly confirmed workspace deletion route retains its inherited data cascade. D-02 account closure preserves results and assignment/review history under the de-identified account. Automatic purge and retention periods remain pending policy review.

## API contract

All paths below are relative to `/api`. Assignment mutations retain the existing endpoint URLs and response envelopes.

| Method and path | Contract |
| --- | --- |
| PUT `/workspaces/:workspaceId/results/:resultId/assignment` | Active workspace owner/admin sends numeric `assigneeId` and optional boolean `restart`. Returns 200 with `{ assignment }`. A chosen assignee must be an active current workspace member with platform role `USER`. |
| DELETE same path | Cancels the latest open task and returns 204. Repeated cancellation also returns 204 while that row remains latest. A latest completed row returns 409 and missing history returns 404. |
| GET same path | Returns `{ assignments }` newest first. Workspace owners/admins see that result's assignment history. Ordinary current members see only their own rows. Archived workspace history uses the same read scope. |
| GET `/review-assignments` | Returns the caller's scoped assignments with `scanJobId`, `workspaceId`, `workspaceStatus`, and `originalUrl`. Defaults to open and completed to fit the existing task view. Optional `status=OPEN\|COMPLETED\|CANCELLED\|ALL` selects other views. |
| POST `/results/:resultId/reviews` | D-05 request and 201 review response shape. A qualifying submission resolves the applicable assignment in the same transaction. Refresh assignment data after success. |

Assignment rows contain `id`, `scanResultId`, `assigneeId`, `assignedById`, `assignedAt`, `status`, `resolvedAt`, `resolvedById`, `cancellationReason`, and `completedReviewId`. Resolution fields are nullable. Validation returns 400, missing session 401, insufficient role 403, inaccessible scope or unavailable assignee 404, and archived or unprocessed result conflicts 409.

PUT and DELETE address the current assignment for a result. A request ordered after a reassignment acts on the current state at that time. Retries are state-based. An intentional restart should be submitted once and followed by a refresh. Repeated review POSTs append authorized decisions per D-05. Only the first qualifying review for an open round can resolve it.

## Before and after code paths

| Area | D-05 baseline | D-06 |
| --- | --- | --- |
| Workspace assignment writes | `routes/workspaces.js` upserted the single result row or deleted it | Same endpoints use the result-local latest row, append a new round, and resolve prior rows without deletion |
| Review | `routes/scan.js` inserted a review inside `scanWrite` | Same validation and append-only insert, with a conditional assignment update through `lib/reviewAssignment.js` in that transaction |
| Account and membership changes | `lib/accountLifecycle.js` deleted assignments on deactivation. Member removal hid them through scope | Shared cancellation update records disposition. `routes/workspaces.js` scopes member removal to that workspace and `routes/admin.js` also handles loss of SEO role |
| Scans and reports | D-04 follow-up result IDs and D-05 latest-review resolution | New result IDs have independent histories. Existing status projections continue to derive from manual reviews |

The D-03 PostgreSQL transaction advisory lock serializes the participating API writes and rechecks current account, scope, workspace and role inside the transaction. If review wins a race, completion survives a later cancellation, removal, archive or closure. If a membership removal or archive wins, subsequent review authorization fails. If reassignment or cancellation wins and the old reviewer retains normal permission, that review can still affect the D-05 effective status without resolving the former assignment. There are no additional external calls in assignment transactions.

## Database integrity and alternatives

Migration `20261208060000_review_assignment_lifecycle` changes the relationship from one assignment per result to one-to-many history. A partial unique index permits one open row per result. A check constraint enforces terminal fields. A composite foreign key matches the completion review ID, result ID and reviewer ID to the assignment, and a unique index prevents reuse of that review as completion evidence. The SQL migration owns the partial index and check constraint because Prisma 5.22 cannot express those rules. Keep them in subsequent migration reviews.

The migration leaves eligible D-05 routing rows open, including those in archived workspaces, and cancels legacy rows without a current eligible assignee as `LEGACY_INELIGIBLE`. No prior review is attributed as completion. D-05 overwrites and hard-deletions could already have erased routing history. Surviving review timestamps cannot reconstruct assignment boundaries. Migration should run during a backend cutover with old D-05 writers stopped. Restoring a backup is the rollback path if the schema upgrade must be reverted. The old one-row constraint cannot safely express D-06 history once multiple rounds exist.

Alternatives considered conceptually:

- Timestamp inference would continue to misclassify legacy reviews and could link the wrong evidence after reassignment.
- A mutable assignment plus a separate audit/event table would add a second representation and require reconstructing or synchronizing it. A row per routing round carries both current state and history.
- Per-result row locking could reduce unrelated write contention. Eligibility changes span membership, accounts and potentially many results. Reusing the D-03 lock keeps a single ordering across those writes. Its global contention remains a scale consideration.
- Each review performs one conditional update for a workspace result and skips that update for personal results. Manager writes use one latest-row lookup backed by the result/history index. The personal queue reads by assignee and projects URL/job/workspace fields together. The per-result history endpoint loads only that result's scoped assignment rows. No per-row review lookup is required. History and inbox are unpaginated, as the original inbox was. D-06 makes no new throughput or query latency claim.

## Requirements and design revision notes

- **UCD / UC-05 UCFD** — Add Assign/Reassign/Cancel Review and View Assigned Reviews under result review. Associate assignment management with workspace owner/admin only. Add the valid review and atomic completion postcondition and the alternate path for other reviewers. Keep the original evidence and report/export flow.
- **UC-06 UCFD** — Clarify workspace admins' assignment-management permission separately from owner-only membership management. Record cancellation on departure or loss of SEO access and pause on archive. Include archived read behavior and retained history in the postconditions.
- **SRS FR-7.4 and US-WS-12** — Add current eligible assignee, one open task per result, assignee-only completion with exact review linkage, reassignment and cancellation history, and historical access checks. The backlog targets flagged results. The existing API also accepts any checked result because FR-7.4 describes a result and specifies no flag predicate.
- **SRS Appendix D** — Record the chosen completion and reassignment rules and the direct API evidence in D06_VERIFICATION.md. Replace the legacy completion open item. Keep browser integration, access review and retention decisions visible.
- **ERD** — Show SCAN_RESULT 1:N REVIEW_ASSIGNMENT, an optional one-to-one completion reference to MANUAL_REVIEW, user links for assigner, assignee and resolver, and status and resolution fields. Map existing physical columns `assignee_user_id` and `assigned_by_user_id` and replace the draft's completed-at-only field with `resolved_at` and explicit state.

## Kristoff frontend handoff

Replace the `myReviewSince` timestamp heuristic and per-row detail requests in `tracelink-web/src/pages/ManualReview.jsx` with `status`, `resolvedAt`, `completedReviewId`, and the list's URL and context fields. Treat open work in archived workspaces as read-only and refresh both task data and result state after review. Display cancelled history via the explicit filter. Use result assignment history in `ResultDrawer.jsx` to show the active owner/admin controls, current assignee and prior rounds. Offer a clearly labeled new round for the same reviewer after completion using `restart: true`. Refresh after a stale conflict. Preserve D-05 effective/automated status handling. Test the picker and task flow for owner, admin, assignee, other member, outsider, archived workspace and account/member removal. No frontend source changed in this backend milestone.

Resend assignment notices, deadlines and priorities remain outside this milestone. No new service or dependency was added. See [D06_VERIFICATION.md](D06_VERIFICATION.md) for reproducible local evidence and remaining acceptance.

# TraceLink D-04 · Administrator retry and stale-result revalidation

December 8, 2026 · Backend implementation and fixture verification by Amiel. Kristoff owns frontend integration.

## Baseline and requirements

Implementation starts from the exact D-03 ZIP, SHA-256 `d9d186200cdcd1324277b638a4040ad1c0f43f3c200627843b7334cf56b8bd80`. The ZIP was extracted into an isolated local copy. The earlier changelog entries, migrations, lockfiles and D-01/D-02/D-03 milestone records remain in this checkpoint. Account retention and privacy policy remain pending professional consultation. The application has no new automatic purge.

Reviewed the labeled paper and team-review extracts (UC-02, UC-04, UC-05 and the respective activity and fully dressed use cases), the corrected UC-04 activity diagram and use-case diagram, SRS v0.2 text in `merge_s.txt`, the implementation handover, and D-03 repository records. The sources describe batch preparation, cache freshness, explicit internal inspection and retry, and preservation of automated and manual findings. The SRS's five-minute cache description differs from D-03 code, which defaults to 168 hours. This change keeps the observed code's configurable default.

| Area | Observed in the D-03 baseline | D-04 implementation |
| --- | --- | --- |
| UC-02 batch processing | Upload normalized URLs and flagged invalid and duplicate rows. API called `findReusable` before enqueue. Worker independently checked the cache for ordinary tasks and could reuse analysis while evaluating a different keyword. | Retains both lookup points. New uploads distinguish trailing slashes in non-root paths. Reuse checks the stored normalized URL, current criteria version and evaluator provenance. |
| UC-04 job inspection | ADMIN listed jobs and opened diagnostics. SEO could retry a failed job. Retry queued every processable URL and bypassed worker cache. | ADMIN can inspect eligibility, retry failed jobs, and refresh terminal jobs in the explicit internal API. SEO has scoped eligibility and refresh endpoints and keeps the failed-job retry endpoint. |
| UC-05 results and reports | Individual reviews were linked to automated results. The cache page could mark entries stale for a later scan. | Authorized users can schedule stale revalidation directly. Source results, reviews, assignments and exports stay attached to the source job. Follow-up results and exports identify processable rows excluded from the follow-up as `NOT_SELECTED`. |
| Freshness and identity | One cache record per `scopeKey + sha256(normalizedUrl)`. Operational status, freshness state and expiry filtered reuse. Evaluation matched provider, model and case-folded keyword, with no explicit rubric version. | Keeps the indexed identity and uses exact trimmed keyword plus provider and model identity that includes the rubric revision. A valid technical and structural snapshot can still supply inputs for evaluation when only the evaluation identity differs. |

## Eligibility, HTTP contract and history

All paths are under `/api`. Use existing session authentication.

| Operation | SEO with current scope access | Platform ADMIN |
| --- | --- | --- |
| Preview eligibility | `GET /jobs/:jobId/revalidation` | `GET /admin/jobs/:jobId/revalidation` |
| Retry a FAILED job | `POST /jobs/:jobId/retry` | `POST /admin/jobs/:jobId/retry` |
| Refresh a terminal job or one eligible row | `POST /jobs/:jobId/revalidate` | `POST /admin/jobs/:jobId/revalidate` |

Refresh accepts an optional JSON body with `urlId` (the URL row ID returned in job results). Preview accepts `?urlId=<id>` and reports eligible and reusable URL IDs, excluded row count, active job/overlap indicators, archive and personal-owner state, existing follow-up and retry-limit status. The POST recalculates eligibility under lock. Preview can be used on archived workspaces by authorized readers. Access to workspace results and exports follows current D-03 membership. Internal ADMIN can operate only through internal endpoints and cannot run ordinary SEO routes. Internal revalidation of personal jobs requires an active personal owner. The original owner can see the ADMIN-created follow-up in the same personal scope. Other personal scopes and workspaces retain their original cache keys.

1. Verify account, session, role and resource scope within the lifecycle transaction. Check workspace write state and lock the batch before determining write eligibility.
2. Consider processable rows from the source snapshot or the selected URL in that snapshot. A failed submission can also have missing outcomes. If the source is a D-04 follow-up, consider only its persisted selection. Invalid, duplicate and out-of-snapshot rows do not enter the queue.
3. Skip complete usable fresh hits. A prior operational row can be refreshed when its cache is absent, marked stale, expired or unsuitable for the current evaluation. Worker task failures, timeouts, network failures, and HTTP 429, 502, 503 and 504 can be retried. Other recorded technical failures, including HTTP 403, HTTP 404 and blocked addresses, do not qualify for automatic reprocessing. An unsuitable evaluation with a fresh usable page can be recomputed from that page. Prior failures stay available for diagnosis.
4. Check for active work. A selective follow-up conflicts with any active job in the same batch and with overlapping normalized URLs in other batches in the same cache scope. Ordinary scans also check overlap with active selective jobs. Transaction serialization, the existing unique retry link, and deterministic BullMQ task IDs provide deduplication at the relevant boundaries. Ordinary scans retain their existing behavior when they overlap only with other ordinary scans. Equal URLs in different scopes may run independently.
5. Create a linked follow-up job and submit only selected rows. Return `202` with `jobId`, `batchId`, `totalUrls`, `status`, `retryOfJobId`, and `selectedUrlCount`. A repeat request for the same follow-up returns `200` with its job ID. A request for a different individual row after a follow-up exists returns `409`. Use the job-wide refresh initially to schedule all eligible rows in one follow-up. A later ordinary scan can start a new snapshot. A source with no eligible rows, incompatible job status, active conflict, archived workspace or exhausted lineage returns `409`. Invalid IDs return `400`, missing or out-of-scope resources `404`, and session/role failures `401`/`403`.
6. Selective lineage allows up to three D-04 follow-ups. Queue retry allows up to three attempts per row with 500 ms and 1,000 ms delays for the worker's transient HTTP/network category. Permanent outcomes are persisted immediately. A stopped-worker heartbeat or Redis submission failure produces `503` and the failed child job ID. Once service returns, retry from that failed child within the limit. Heartbeats expire and are an availability hint. A worker can stop after submission. Redis and PostgreSQL do not share an atomic commit. Stable IDs and the worker's DB preflight reduce duplicate and late work. An API hard stop after DB commit or an accepted job whose workers stop indefinitely still requires operational diagnosis.
7. Persist child outcomes and cache updates using the existing batch lock. Worker redeliveries skip saved rows and closed jobs. Source rows, their reviews and assignments keep their IDs. PostgreSQL stores the relationship, selected rows, actor and timestamps. The existing optional MongoDB logger records `SCAN_REVALIDATION_REQUESTED` with actor, correlation and source/child IDs and records queue, worker and completion events. Operational logging requires existing MongoDB configuration and is best effort.

## Code map

Paths in this section are relative to `tracelink-api`.

| File | Relevant functions and behavior |
| --- | --- |
| `src/routes/scan.js` | `selectiveScan` handles preview, eligibility, transactional ADMIN/SEO writes and status responses. `overlappingJob` compares active same-scope selections. `createProcessingJob`, `reuseFreshResults`, and `submitScan` populate selection, copy full hits for ordinary scans, and enqueue remaining tasks. |
| `src/lib/scanAuthorization.js`, `src/lib/accountLifecycle.js` | `accessibleJobWhere` gives the original personal owner access to an internally initiated D-04 follow-up. `scanWrite`, `currentActor`, `lifecycleTransaction` and `deactivationBlock` keep role, membership, session, archive and account-deactivation constraints in force. |
| `prisma/schema.prisma`, `prisma/migrations/20261208030000_selective_revalidation/migration.sql` | Two additive job fields, `selectedUrlIds` and `revalidationDepth`. Empty selection on legacy jobs keeps the legacy full-batch representation. Existing results and cache rows need no rewrite. |
| `src/lib/normalizeUrl.js`, `src/lib/scanCache.js` | `normalizeUrl` keeps significant path slashes and removes fragments. `scopeOf`, `findFreshRecords`, `findReusable` and `loadCachedOutcome` implement cache lookup. `buildCachedOutcome` and `canReuseEvaluation` check suitability. `refreshCacheRecord` updates after real checks and can invalidate a record after a later check fails. |
| `src/lib/evaluatePage.js` | `EVALUATOR` identifies the deterministic mock and rubric. Bump the rubric version when criteria or interpretation changes. A future live evaluator must use its own provider/model/version identity. Legacy mock results remain historical and cannot satisfy a live identity. |
| `src/worker.js`, `src/lib/scanRetryPolicy.js` | `processScanTask` loads cache before `fetchScanOutcome`, runs evaluation only when necessary, and persists the result through the original outcome writer. `isRetryableOutcome` and `needsRevalidation` share transient criteria. The URL guard, manual redirect checks, timeout and body limit remain in the fetch path. No access-control bypass or authenticated crawling was added. |
| `src/queue/queue.js`, `src/lib/scanOutcomes.js`, `src/lib/jobRows.js` | `hasScanWorker` uses existing expiring worker keys. The API Redis producer bounds individual command waits. `recordScanOutcome` checks selection under the batch lock. `getJobRows` exposes skipped eligible rows as `NOT_SELECTED` in child results and exports. |

## Alternatives and complexity

- **Keep cache-aside and the indexed one-slot record.** A batch lookup probes the scope/URL index and maps returned records by fingerprint. For `n` candidate rows and `c` cache rows, application planning is approximately O(n) time and O(n) memory with bounded-size URLs. Individual B-tree probes are roughly O(log c), subject to selectivity and the planner. Consult the measured plan for the cache lookup. The overlapping-job query also scales with active jobs and their selected IDs in a scope. Completion and result writes continue to share the batch row lock.
- **Reuse stage inputs within one record.** Current reuse already distinguishes technical/structure reuse from evaluation reuse. A provider/model/criteria/keyword mismatch or failed evaluation can require only evaluation when the prior page is still fresh. One slot per URL/scope avoids migrations for independent caches or a new retention policy. Repeating mismatched keywords can repeat mock evaluation until a new physical observation creates a suitable cache record.
- **Considered independent technical, structure and evaluation caches.** They could retain multiple keyword/model outputs against a shared content snapshot. That adds storage cardinality, invalidation rules and lineage links. D-04 uses the existing page and evaluation relations.
- **Considered content fingerprints and conditional HTTP.** The analyzer already stores a visible-text fingerprint. Using it to suppress new evaluation across visits requires complete criteria/input versioning and safe handling of cases where headings or other inputs change while text stays the same. ETag/Last-Modified conditional requests could reduce downloads but still make a network call and depend on server behavior, redirect chains and request variants. Neither optimization was implemented. Content changes inside TTL can be handled by authorized stale marking or after expiry.
- **Use existing BullMQ backoff plus scoped submission deduplication.** This covers the specified repeat submissions without introducing a distributed lock service or a transactional outbox. Outbox reconciliation, durable worker leases for orphan jobs and adaptive Retry-After/jitter coordination remain design options. No new external dependencies or infrastructure were introduced.
- **Legacy URL normalization.** Historical rows previously stored without a significant trailing slash keep their original stored scan target and history. A fresh upload preserves the slash and uses the correct distinct key. Re-upload the input if the original scan target was normalized by the old rule.

## Requirements and architecture revisions for the defense

| Record | Suggested revision to reflect this checkpoint |
| --- | --- |
| UCD and UC-02 UCFD/activity | Keep SEO as batch actor. Add cache-aside lookup before guarded HTTP, with full hit, evaluation-only and full processing branches. Maintain invalid/duplicate exclusions and the user/workspace boundary. |
| UCD and UC-04 UCFD/activity | Link internal ADMIN to preview, retry and refresh under Inspect Scan Jobs. Show the eligibility, active conflict, worker heartbeat/queue failure, linked child and audit branches. Separate the internal API from ordinary SEO endpoints. |
| UCD and UC-05 UCFD/activity | Add a scoped stale-refresh action from results. Leave the source automation/review and report attached to the source ID. Follow-up is scoped to selected rows and can be opened separately. |
| SRS FR-6.4–6.7 | Replace five minutes with configurable 168 hours from the original physical check. Specify cache compatibility, manual stale marking, selection, replay bounds, permanent and transient classes, and clear failure responses. Keep job lookup by ID/status and add eligibility preview. |
| SRS FR-7.1–7.5 and FR-8.1/8.7 | Add child status/export semantics and the action's role/scope controls. Reference worker heartbeats for preflight. Keep automated and manual outcomes distinct. Record browser workflows and operational monitoring as separate acceptance checks. |
| ERD/deployment | Show `scan_job.retry_of_job_id` and the two D-04 job fields. Keep existing PostgreSQL cache/result relations and separate Redis queue, worker, optional MongoDB log storage, and mock evaluation. Annotate that exact scope and evaluator compatibility are tested in the API and worker. |

The following diagram shows the revised backend activity for UC-02, UC-04 and UC-05.

```mermaid
flowchart TD
    SEO[SEO batch start] --> Check[Check account and scope]
    Admin[ADMIN inspection or SEO results refresh] --> Role[Check role and resource]
    Role --> Plan[Read source and current eligibility]
    Plan -->|Eligible and writable| Child[Create linked job with selected rows]
    Plan -->|Conflict or no eligible rows| Reply[Return status and explanation]
    Check --> Cache[Find compatible fresh cache]
    Cache -->|Full hit| Copy[Save copied outcome]
    Cache -->|Needs work| Queue[Enqueue pending rows]
    Child --> Queue
    Queue -->|Unavailable| Failed[Record failed child or scan]
    Queue --> Worker[Check active task and current cache]
    Worker -->|Fresh page, evaluation mismatch| Mock[Run mock evaluation]
    Worker -->|Miss or stale| Fetch[Guarded HTTP and extraction]
    Worker -->|Full hit| Save[Save job outcome]
    Fetch --> Mock
    Mock --> Save
    Save -->|Real observation| Update[Update scoped cache]
    Save --> History[Read results and exports by job ID]
    Copy --> History
```

## Acceptance and reproduction

Use Node and the API's existing lockfile. Run `npm ci` in `tracelink-api` when dependencies are needed. Set `DATABASE_URL` to a fresh local PostgreSQL database named `tracelink_d04_test` or with an allowed test suffix. Run `npx prisma migrate deploy`, `npx prisma generate`, then:

```text
node --test test/cache-revalidation.test.js
psql <local-D04-database-url> -X -f test/cache-revalidation-plan.sql
```

Use separate disposable `tracelink_d03_test` and `tracelink_d02_test` databases with the same migrations for `node --test test/scan-authorization.test.js` and `node --test test/account-lifecycle.test.js`. Run `node --test test/transactional-email.test.js` against a disposable local database with `TRACELINK_LIVE_TEST=0`. The D-04 harness drives actual HTTP routes and the worker task function using a stand-in queue and controlled in-memory page responses. It wraps the real extraction and mock evaluator functions, counts actual invocations, and performs real PostgreSQL reads and writes.

## Kristoff frontend handoff

- In Admin Jobs, add eligibility preview, failed-job Retry, and Revalidate using the internal routes. In authorized results/history screens, add preview and Revalidate using the SEO routes. Send `urlId` for a row action and omit it for all eligible rows. Keep the existing SEO failed-job retry button on its current endpoint.
- Show the eligible count, skip fresh hits, disable actions when the source or overlapping work is active, and respect archive and retry-limit fields. Explain 409 and 503 messages from the server. Link the response to the child job and retain the source link. Treat a 200 repeat as navigation to the existing child.
- Label `NOT_SELECTED` as “Not selected for this scan” in the child table, filters and badges. Render existing source rows and historical reviews as recorded. Use existing status polling. Keep internal roles on the internal screens.
- The frontend and its lockfile are preserved in the ZIP. Browser integration and browser QA remain pending. Amiel can reproduce and verify the backend without Rehan or a live AI key.

## Verification evidence and remaining gaps

See `D04_VERIFICATION.md` for the measured runs, indexed query plan, and regression counts. Live Redis/BullMQ delivery, worker heartbeat behavior in deployment, MongoDB event delivery, frontend/browser behavior, provider calls and actual token or monetary savings were outside the fixture run. The checkpoint is local. No GitHub or production state was changed.

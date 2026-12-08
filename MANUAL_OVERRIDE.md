# D-05 Manual Override Propagation

Backend checkpoint for DarkTriad, December 8, 2026. Amiel owns backend integration and Kristoff owns the frontend handoff. This milestone has no Rehan dependency.

## Baseline and requirements

The Windows workspace copy of `TraceLink-20261208_Amiel_Discrepancy04-CacheRevalidation.zip` matched SHA-256 `194bd30572ee3400aff4877b0d207a148c834048001c9b8fd80066634f35efc4`. Development used an isolated extraction and disposable PostgreSQL. Prior implementation records and 19 migrations are included in the cumulative package.

The sources were Figure 7 and Table 7 of `TraceLink_Final_Paper_Corrected_Labeled_Use_Cases.docx`, the earlier Review Scan Results and Reports activity flow (labeled UC-02 in `UC-02_Review_Scan_Results_and_Reports.png`), and F7, UC-05 and Appendix D of `TraceLink_SRS_Draft_v0.3.docx`. Appendix D proposes effective status for counts and filters and displaying both original and effective status. Record team sign-off in the SRS before marking that open decision closed.

| Source | D-05 behavior and verification |
| --- | --- |
| UC-05 and FR-7.1 | Authorized readers get effective and original status, with automated HTTP, redirect, page and AI evidence still attached. D-05 checks an effective BROKEN result with original OPERATIONAL and HTTP 200. |
| FR-7.2 | Status filters match the effective row status. Search, structural findings and AI labels continue to use their existing source fields. Tests compare filtered rows to whole-job summaries. |
| FR-7.3 and S6 | Reviews remain separate and keyed to the exact result. Reviewer, reason and creation time stay in history. Tests cover multiple decisions, concurrent inserts and equal timestamps. |
| FR-7.4 and US-WS-12 | Existing assignment linkage stays at `scan_result_id`. D-03 regression covers assignment access. Completion and reassignment policies belong to D-06. |
| FR-7.5 | CSV and XLSX use the same filtered rows and include both statuses and latest review provenance. Successful generation submits an export event to the existing logger. Existing generation errors follow the same error path. Live log persistence remains pending. Tests read both downloaded formats. |

## Before and after

Previously the write route appended a review and the detail/history routes resolved the latest decision. The list and export routes used the original technical status through `getJobRows`. Dashboard and analytics components using that summary therefore showed the automated breakdown even when the detail displayed an override.

The existing job authorization middleware runs before either list or export. `getJobRows` then reads job rows and latest reviews in one repeatable-read transaction. It projects both row statuses, computes whole-job breakdowns, and applies filters to the same projected rows. The export builders use that projection directly. Result detail and review history use the same decision rule.

An active authorized SEO user adds a review through the existing transactional write path. A successful override applies to the selected result. A confirmation makes its automated status effective again. Rows excluded at upload, pending rows and rows omitted from a selective job retain their existing workflow statuses. A review affects subsequent read requests on the source job. Export endpoints generate a fresh download for each request. The D-04 schema and export route show no saved report artifact or retrieval path. A file already downloaded remains the copy generated at the time of that request.

## Data integrity and algorithm

- `tracelink-api/prisma/schema.prisma` defines `ManualReview` with the result and reviewer foreign keys, decision, reason, optional override status, creation timestamp and composite `(scanResultId, id)` index. No D-05 migration or backfill was needed. Existing reviews participate immediately.
- `tracelink-api/src/lib/resultReview.js` resolves history in descending review ID order, preserving the detail endpoint's established ordering. The highest persisted ID wins among the reviews visible to the request. The timestamp is displayed as provenance. IDs resolve timestamp ties and define a deterministic outcome even if transaction start times or commit order differ. A confirmation uses the technical status, as does a missing override on a legacy entry.
- The same module uses a parameterized PostgreSQL lateral lookup limited to checked results in the selected job. The existing index supports a backward scan with a one-row limit per result. The API issues one additional lookup query per list or export, independent of row count. PostgreSQL may perform one indexed probe per result within that statement.
- `tracelink-api/src/lib/jobRows.js` merges reviews by result ID and classifies rows in upload order. The JavaScript pass uses O(U + R) time and memory for U upload rows and R returned latest reviews, excluding existing findings, text and format generation costs. Whole-job counts precede request filters. The repeatable-read snapshot prevents the job and review queries from observing different database snapshots in one response.
- A complete SQL projection could also group and filter effective statuses. It would duplicate the current upload-row selection rules, findings, AI token handling and search across ORM and SQL unless those were moved together. Fetching review histories and choosing the latest in JavaScript would transfer older rows on every poll. A stored effective-status column would add a concurrent write invariant and a migration. The implemented query fetches current review metadata and reuses the same JavaScript classification in list and export.
- `tracelink-api/src/routes/scan.js` keeps `scanWrite` in `tracelink-api/src/lib/scanAuthorization.js` for transactional authorization and the archived workspace guard. A historical review remains applicable when the author later loses access. The author had to be authorized at submission. Assignment records in `tracelink-api/src/routes/workspaces.js` neither grant a write nor change the review ordering.
- `tracelink-api/src/lib/scanOutcomes.js`, `scanCache.js`, `scanRetryPolicy.js`, `src/worker.js`, the diagnostics in `src/routes/scan.js` and the failure aggregates in `src/routes/operations.js` continue to consume automated outcomes and lifecycle state. A cached or revalidated child result has its own ID and begins with no review. The original result and its history remain queryable.

## API contract

| Route | Contract |
| --- | --- |
| `GET /api/jobs/:jobId/results` | Each row exposes `status` and its alias `effectiveStatus`, the pre-review classification as `originalStatus`, the nullable raw technical value as `automatedStatus`, and nullable `latestReview` with `id`, `reviewerId`, `decision`, `overrideStatus` and `createdAt`. `summary.byStatus` is effective and `summary.byOriginalStatus` is the original whole-job breakdown. `status` filters match effective values. |
| `GET /api/results/:resultId` | `technicalResult.technicalStatus` and the top-level `automatedStatus` expose the original technical value. `effectiveStatus` resolves the current decision. `manualReviews` includes reason and full provenance in descending ID order. |
| `GET /api/results/:resultId/reviews` | Returns `scanResultId`, `automatedStatus`, `effectiveStatus` and ordered `reviews`. |
| `POST /api/results/:resultId/reviews` | Accepts `decision` (CONFIRMED or OVERRIDDEN), a nonblank `reason` of up to 1,000 trimmed characters and a supported `overrideStatus` on overrides. Returns 201 with the appended review. Repeated valid submissions each create history. |
| `GET /api/jobs/:jobId/export?format=csv\|xlsx` | Uses the list filters. The former Status header is now Effective Status. Original Status, Review ID, Review Decision, Reviewer ID and Reviewed At (UTC) are appended. Unreviewed rows have empty review cells. XLSX Summary shows both whole-job breakdowns separately. Notes remain in authorized detail/history and the export carries numeric reviewer IDs. |

The existing scope policy admits active SEO users in personal scope or a workspace they can currently access. Missing authentication returns 401, internal roles on ordinary SEO routes receive 403 and missing or out-of-scope resources return 404. Invalid review input or export format returns 400. Unchecked results or archived workspaces reject review writes with 409. Authorized archived reads and downloads remain available. The internal administrator job inspection and retry interfaces retain their explicit scope.

## Verification

Fresh disposable PostgreSQL 16.16 databases on loopback applied all 19 migrations. Prisma Client generated from the packaged schema. HTTP and evaluator fixtures were local and controlled. The worker task function and route handlers ran against PostgreSQL, with simulated queue delivery, inert page responses and simulated Resend.

| Suite | Passed | Failed |
| --- | ---: | ---: |
| D-01 Transactional Email | 1 | 0 |
| D-02 Account Lifecycle | 1 | 0 |
| D-03 Scan Authorization | 8 | 0 |
| D-04 Cache Revalidation | 6 | 0 |
| D-05 Manual Override | 4 | 0 |

Counts include parent tests where Node reports them. D-02 emitted the existing missing-worker-heartbeat warning from its queue double. `tracelink-api/test/manual-override.test.js` exercises role and scope rejection, original/effective status across surfaces, filter counts, actual CSV and XLSX cells, append-only concurrency, tied timestamps, confirmation, archived writes and reads, unchanged scan and cache rows, warm cache reuse, and historical source versus selective child behavior. A review over an originally operational result leaves the original row eligible for cache reuse and later stale revalidation. D-04 independently covers bounded retry, transient and permanent failure handling.

### PostgreSQL query comparison

`tracelink-api/test/manual-override-plan.sql` uses `EXPLAIN (ANALYZE, BUFFERS)` on the disposable D-05 database after the API suite. It adds 1,000 synthetic results to a two-result job, 250 of which have 20 reviews each. Both query shapes return 250 latest reviews. The benchmark rolls back these fixtures.

| Query | PostgreSQL execution times (ms) | Median (ms) |
| --- | --- | ---: |
| Indexed lateral lookup | 4.927, 4.823, 3.016 | 4.823 |
| Join and DISTINCT ON | 8.627, 9.317, 15.284 | 9.317 |

The lateral plan used a backward scan of `manual_review_scan_result_id_manual_review_id_idx` with 1,002 probes. Its first measured plan reported 2,266 shared buffer hits and two reads. The first DISTINCT ON plan reported 63 shared hits and sorted joined rows before deduplication. The smaller runtime for the lateral query is specific to this local workload and review density. Three observations per query measure database execution only. They exclude HTTP, application mapping, workbook generation, production concurrency and other data distributions.

## Kristoff frontend handoff

- In `tracelink-web/src/pages/ScanResults.jsx`, display the effective row badge and show original status on reviewed rows. Distinguish the human decision from technical, structure and AI evidence in the detail drawer. Refetch the result, job summary and currently filtered list after review submission so a row can move out of the active filter.
- `tracelink-web/src/pages/Reports.jsx` already consumes the scoped results summary and export route. Label status filters and preview counts as effective and surface the scope and format of the generated download.
- `tracelink-web/src/pages/Analytics.jsx` and `tracelink-web/src/components/LinkHealth.jsx` aggregate per-job `summary.byStatus`. Call those labels effective outcomes and preserve the existing job population and time window. Use `byOriginalStatus` when a view is meant to describe automated link health. Operational failure rates and job progress continue to use processing evidence.
- `tracelink-web/src/pages/ManualReview.jsx` already shows effective status and uses an assignment-completion heuristic. D-06 owns any lifecycle change there. Browser acceptance should cover the detail drawer, updates to filter and report previews, and downloading both formats after an override.

## Paper and SRS revisions

1. In Figure 7 and Table 7, show derivation of the current status after loading technical findings and review history. Show the allowed write as a separate review, followed by rereading the list, filter counts and report data. Keep refresh on the linked-job flow from D-04.
2. In F7, clarify effective counts and status filters, the two export columns, reviewer provenance, and the definition of a confirmation. In Appendix D, record the team's decision and update the UC-05 implementation assessment. Reconcile the actor table with D-03's separation of SEO review and internal administrative inspection.
3. Keep the ERD's result-to-review one-to-many link and identify the existing composite index. Document the effective status as a read-time derivation. Update the test appendix with the measured suite results and pending browser and live service checks.
4. Document reports as generated downloads in the reporting component. Stored report versions and retention periods require a separate team decision. Privacy and retention remain pending professional consultation. This checkpoint adds no automatic purge.

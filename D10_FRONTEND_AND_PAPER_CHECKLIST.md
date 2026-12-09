# D-10 frontend API and paper handoff

For Test #5 role, invitation and support changes, see the [post-D10 checklist](POST_D10_FRONTEND_AND_PAPER_CHECKLIST.md).

## Kristoff · SEO Analytics

Continue calling `GET /api/jobs?page=1&pageSize=100` without a status filter. Keep its first-page job list, total and ordering for existing charts. Filter that page for COMPLETED, then take the first 15 IDs in response order. If there are zero IDs, display an empty sample and skip the second request. For a nonempty sample, call `GET /api/jobs/analytics?jobIds=14,12,11` with the same authenticated request helper. The second request uses a single scoped read snapshot. The list and summary requests have separate snapshots.

The response is `{ jobs, unavailableJobIds }`. Each visible job entry contains exactly the D-08 per-job fields plus `partial`. Job entries preserve requested order. Missing and inaccessible IDs share the same unavailable representation. HTTP 400 indicates malformed, out-of-range, duplicate or excessive IDs. HTTP 401 and 403 use the existing sign-in and SEO guards. Treat a server/network failure as unavailable coverage and keep the first-page charts visible. Retry the cohort with a fresh list if access or job state may have changed. A member may read archived workspace history under the existing read rules. Member export and mutation permissions still apply to their respective endpoints.

Display requested, available and partial job counts with checked versus selected coverage. Partial is true for a non-COMPLETED job or when checked rows are below selected rows. A FAILED job may carry checked observations when explicitly sampled elsewhere. Keep the current page's COMPLETED-only sample by default. Sum the count maps over available jobs for checked findings, evaluation labels, original/effective technical statuses and original failure types. Count each job's checked result separately even when scans share a batch or revisit a URL. Keep checked UNKNOWN and empty/missing buckets distinct from unavailable coverage. Use the effective map for the reviewed outcome view and the original map for automated outcomes. Keep the existing per-job Analytics, results, export and details calls for their respective workflows.

## Kurt · browser and integration acceptance

- Verify empty, full, mixed unavailable, partial and failed-response states, including sign-out and membership changes between requests. Confirm 14 completed jobs inside a 100-row mixed page remain 14 even if older completed jobs exist.
- Compare graph counts with the D-08 per-job summaries. Include a revalidation child, checked UNKNOWN, a latest confirmation superseding an override, an incomplete job, and a URL repeated in independent jobs.
- Verify the first-page counts and timing charts, archived access, export/assignment guards, separate platform-role pages, support handoff, and production exclusion of demo credentials. Complete the inherited D-08/D-09 gates alongside this integration.

## Paper, SRS and diagram checklist

| Reference | Revision for team review |
| --- | --- |
| UCFD Table 7, activity Figure 7, FR-7 group | Show first-page cohort selection, bounded scoped summary, checked status and original/effective views, partial and unavailable state. Separate Analytics reads, exports, and review writes. |
| Figures 10 and 27 | Keep the Analytics use case under the SEO role and workspace read scope. Keep platform dashboards distinct. |
| Figures 11–13 | Show an additive bounded API read and PostgreSQL aggregation in the API-to-database path. No data-model change. Preserve optional Mongo, Redis, worker, and mail roles. |
| Figures 14–15 | Carry forward the D-09 relational and document-model corrections and SQL-only constraints. |
| Table 6, Figure 6, cache SRS and paper claims | Record five minutes as the SRS figure pending a team decision. Record configurable 168-hour runtime default as current behavior. Explain future writes, scoped cache keys, selective revalidation and the distinction between freshness and retention. |
| Story/test evidence | Preserve IDs and attach coverage for partial and unauthorized cohorts, review precedence, revalidation selection, and exact caps. Record fixture metrics with the protocol and pending browser evidence. |

Amiel owns backend and evidence. Kristoff owns frontend integration. Kurt owns QA. The D-09 traceability matrix and D-08/D-09 checklists carry forward for the rest of the requirements.

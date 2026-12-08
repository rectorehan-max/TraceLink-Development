# D-10 Algorithm and Code Optimization

D-10 starts from the SHA-256-verified D-09 checkpoint. The approved runtime change is the additive scoped checked Analytics endpoint in `tracelink-api/src/routes/scan.js` and `src/lib/cohortAnalytics.js`. D-08's per-job Analytics, full results, exports and the web implementation remain available. Kristoff's Analytics integration is specified in the handoff.

## Cohort and aggregation algorithm

```text
CLIENT
  list visible jobs, first page with pageSize=100, established order
  take first 15 COMPLETED jobs from that page
  if sample is nonempty, request the ordered distinct IDs in one cohort call

SERVER
  validate 1..15 positive 32-bit integer IDs
  begin repeatable-read transaction
  scope caller's requested jobs using existing job authorization
  for each authorized (job, URL), pick highest result ID
  keep checked valid rows from that job and batch within the selection
  exclude PENDING and NOT_SELECTED, keep checked UNKNOWN
  read the latest manual review by ID for each retained result
  derive original and effective classifications independently
  group and tally coverage, statuses, findings, evaluation labels and failure types
  return ordered summaries and unavailable IDs
```

Job ID remains part of the identity through aggregation. A repeated observation in another job is counted again. Duplicate result rows for one job and URL follow the D-08 last-result-ID rule before exclusion. Original failures, structural findings and mock evaluation labels stay independent of review overrides. The newest confirmation restores the automated classification. Per-job coverage keeps the actual uploaded count and selected/eligible counts. Supported extractor headings use numeric H1 counts or missing count data. The endpoint sets a private no-store response policy.

Let J be sampled jobs, U the sum of their uploaded rows, R candidate results, K checked observations, M the review index size and B output buckets. Full results materialize O(U) rows and transmit O(U) row data. Per-job summaries transmit O(B), while reading and materializing full job row sets. The cohort uses constant HTTP calls for J > 0. Existing job indexes locate candidates. The PostgreSQL latest-result sort can require O(R log R), reviewed status can use O(K log M) indexed lookups, and grouping uses a bounded set of metric expressions per observation. Peak memory and any spill depend on query estimates, metric cardinality, data size and PostgreSQL settings. The request cap bounds job IDs, while uploaded row count controls computational load.

## Compared paths

- Full results reflects the frontend's current request fan-out. The harness derives canonical checked metrics from returned rows because the legacy full-results summary covers a different population.
- Per-job checked Analytics is the D-08 semantic reference. It preserves checked metrics in a compact response but still materializes the upload rows inside each request.
- The scoped cohort uses PostgreSQL for checked selection and aggregation. One snapshot covers authorization and the data for supplied IDs. The initial SQL expanded metric rows per observation. The follow-up evaluated grouping identical input tuples before expanding buckets and summing counts. Evidence for both versions is retained.
- A loop around the full per-job loader behind one endpoint could cut HTTP fan-out while preserving its materialization cost. That option was assessed from the source. The per-job elapsed and database timings measure the observable D-08 path. No timings are attributed to a separate wrapper.

## Benchmark protocol

Windows NT 10.0.26300, Intel family 6 model 158, eight logical processors, Node 24.20.0, Prisma 5.22.0 and PostgreSQL 16.16. Each HTTP request was an actual loopback request to the Express routes with bearer sessions. PostgreSQL was disposable and ran locally. Queue, Mongo and external delivery/provider paths were disabled or mocked. No origin sites were contacted.

The 25-row sparse cohort had 14 completed jobs from a 100-row page containing 86 newer queued jobs and three older completed jobs outside that page. It supplied 322 checked observations. The 250-row dense cohort selected 15 of 17 completed jobs and supplied 3,720 checked observations. Every mode used the same visible first page and ordered IDs in each workload. The parity test includes a personal cohort, archived workspace membership, a failed revalidation child and revised reviews. Each workload included an initial reference read and one checked warm-up per path. Five measured rounds rotated path order at one and three concurrent Analytics loads. That produces 5 or 15 elapsed samples and five database groups per cell. Within a concurrent group the load timings share resources.

Payload bytes count UTF-8 response bodies for the list and result/summary sequence, before compression. Elapsed includes HTTP/body transfer and API processing on this machine and excludes canonical client reduction. The database column sums PostgreSQL logged parse, bind, execute and transaction/control durations per group, including parallel connections. It is a workload measure and can exceed elapsed time. Logging and shared local resources can influence timing. The raw logs and CSV show every measured group. Fixture cardinality and repeated label patterns, loopback, lack of TLS/browser, noisy timing and a small sample limit generalization. Capture tenant-sized cases and deployed traces before making latency or capacity commitments.

## Cache duration and follow-up work

The controlled clock reused one working cached result at 299,999 ms and then evaluated the same persisted expiry at three later offsets. The five-minute setting produced expiresAt = checkedAt + 300,000 ms and reusable counts of 1, 0, 0, 0 at 299,999 ms, 300,000 ms, one hour and 168 hours. The default produced expiresAt = checkedAt + 604,800,000 ms and counts of 1, 1, 1, 0. The adapter exercises the code's strict expiry boundary independently at each offset. D-04 supplies the separate controlled multi-URL cache and selective-refresh workload, including operation counts across the three stages. No live fetch, freshness SLA, or provider billing inference follows from these fixture counts.

Changing the configured duration affects a future real-check write. Previously persisted expiresAt values use the setting that created them. Reuse cannot extend that time. Scope, stale status, original working check and matching evaluation inputs still control reuse. For an A–B–A keyword sequence the one-slot design can retain or rerun evaluations depending on which real check populates the slot. A multi-key design might retain both evaluated inputs but also requires versioning, expiry rules and storage evidence. Content fingerprinting and conditional HTTP are candidates after representative change-rate, extraction and origin validator tests. See the D-10 risk register for scope, DNS, queue, upload and lifecycle details.

## Measured results

Median [minimum, maximum] across every recorded group. Tables and raw timing rows are in the verification directory.
| Rows/job | Loads at once | Path | Elapsed samples | Requests/load | JSON bytes/load | Elapsed ms/load | DB duration ms/group | DB log entries/group |
| ---: | ---: | --- | ---: | ---: | ---: | --- | --- | --- |
| 25 | 1 | full | 5 | 15 | 281728 | 178.75 [166.31, 282.32] | 91.39 [83.35, 107.31] | 335.00 [335.00, 338.00] |
| 25 | 1 | per-job | 5 | 15 | 25921 | 207.92 [139.31, 242.94] | 89.04 [78.29, 116.82] | 335.00 [335.00, 338.00] |
| 25 | 1 | cohort | 5 | 2 | 26192 | 99.37 [66.97, 133.09] | 36.27 [15.38, 41.18] | 29.00 [26.00, 32.00] |
| 25 | 3 | full | 15 | 15 | 281728 | 496.85 [340.23, 603.96] | 260.75 [247.28, 294.92] | 1005.00 [1005.00, 1011.00] |
| 25 | 3 | per-job | 15 | 15 | 25921 | 430.87 [347.02, 518.90] | 268.41 [249.31, 303.79] | 1005.00 [1005.00, 1008.00] |
| 25 | 3 | cohort | 15 | 2 | 26192 | 98.54 [84.23, 131.39] | 101.78 [79.22, 111.89] | 81.00 [78.00, 81.00] |
| 250 | 1 | full | 5 | 16 | 3101153 | 508.07 [457.63, 672.39] | 362.03 [338.37, 474.46] | 358.00 [358.00, 358.00] |
| 250 | 1 | per-job | 5 | 16 | 12396 | 383.80 [337.98, 421.03] | 348.17 [317.81, 398.79] | 358.00 [358.00, 358.00] |
| 250 | 1 | cohort | 5 | 2 | 12684 | 277.31 [226.69, 316.42] | 223.36 [179.55, 261.93] | 28.00 [26.00, 29.00] |
| 250 | 3 | full | 15 | 16 | 3101153 | 1473.21 [1014.27, 1631.29] | 1206.05 [1040.53, 1315.16] | 1074.00 [1074.00, 1074.00] |
| 250 | 3 | per-job | 15 | 16 | 12396 | 1144.29 [997.94, 1411.99] | 1134.57 [1039.22, 1323.24] | 1074.00 [1074.00, 1083.00] |
| 250 | 3 | cohort | 15 | 2 | 12684 | 434.98 [329.44, 575.30] | 1122.41 [838.55, 1200.82] | 80.00 [78.00, 84.00] |

The final grouping expands one set of buckets per distinct input tuple, then adds that tuple's observation count to each matching bucket. It preserves repeated observations. In the dense EXPLAIN the bucket stage returned 1,050 intermediate rows, versus 26,970 in the unweighted plan. The two captured EXPLAIN executions took about 281 and 294 ms respectively, with different planner estimates and buffer activity. These single plan captures explain intermediate cardinality and index use. The HTTP table measures end-to-end performance separately. The result-by-job and latest-review indexes were usable in the initial plan. Additional indexes need a larger tenant distribution and representative write-load measurements.

The unweighted candidate reduced request and payload fan-out but had a dense single-load median of 683.86 ms, compared with 495.65 ms for the D-08 route in that run. With three dense loads it had a 1,252.12 ms median and a higher database duration sum than the D-08 path. The first and second runs have different host timing. Use each run's paired baselines for comparison. The final dense three-load database median was 1,122.41 ms per group versus 1,134.57 ms for D-08, with overlapping ranges. Final aggregate JSON was about 1–2% larger than D-08 per-job summaries because of the sequence wrapper and coverage flags. It was 90.7% to 99.6% smaller than full results in the two fixtures. These are fixture results and support the additive read path and staged frontend integration. See the raw CSV files, two plans and reversible SQL-only change in `verification/d10/`.

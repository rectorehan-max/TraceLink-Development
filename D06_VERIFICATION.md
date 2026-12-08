# TraceLink D-06 verification

Verification took place on 2026-12-08 (Asia/Manila) using Node.js 24.20.0, Prisma 5.22.0 and PostgreSQL 16.16. The API harnesses bound to localhost and used separately named disposable databases. The queue, page/AI fixtures, logging and mail behavior followed the local test harnesses. No production data or live AI was used. No GitHub changes were made.

## Starting checkpoint and requirements

The local `TraceLink-20261208_Amiel_Discrepancy05-ManualOverride.zip` matched SHA-256 `941bf2640c843410c499bbb207579b42f6cdc2150a2877f338ea989ae5b72dea`. ZIP integrity passed before delivery preparation. Review of the local requirement extracts covered UC-05, UC-06 and US-WS-12 in the paper (`paper_dump.txt`, entries 381 and 384 and the backlog table), and FR-7.4, both UCFD tables, the ERD data model and Appendix D in the SRS v0.3 extract (`tracelink_work/merge_s.txt`, entries 178, 206, 209, 267 and 285–304). See [REVIEW_ASSIGNMENT.md](REVIEW_ASSIGNMENT.md) for the resulting design and revision notes.

## Direct API and migration evidence

| Suite | Passed / reported | Evidence |
| --- | ---: | --- |
| D-01 transactional email | 1 / 1 | Simulated Resend through auth and workspace routes |
| D-02 account lifecycle | 1 / 1 | Archive, restoration and closure, historical data, active-work protections and existing lifecycle races |
| D-03 scan authorization | 8 / 8 | Scope, role, export/cache access, archive and membership sequencing |
| D-04 cache revalidation | 6 / 6 | Scope, follow-up selection, retry, cache compatibility and controlled workload |
| D-05 manual override | 4 / 4 | Projection, counts, filtering, export, review ordering, confirmation and follow-up isolation |
| D-06 review assignment | 6 / 6 | Five scenario groups plus their parent test |
| **Total** | **26 / 26** | Node test runner totals include parent tests, with zero failures or skips in the final runs |

The D-02 assertion now expects cancellation history on archive. The D-03 test now expects 204 on repeated cancellation. The D-02 run emitted a circular-dependency warning for the queue mock and completed successfully. The D-06 API run initially rejected an unsupported fixture override value. After the fixture switched to the existing `BROKEN` value, all D-06 cases passed. The upgrade fixture initially exposed a timezone conversion in raw timestamp seeding. The final fixture uses a typed SQL timestamp to verify the stored value consistently.

All six fresh databases applied 20 migrations. The upgrade verification separately applied D-01–05's 19 migrations, seeded two old assignment rows and two reviews, then applied D-06. It checked that eligible archived routing remained open, departed assignee routing became cancelled, the earlier reviews and eligible assignment timestamp were preserved, and the database rejected a duplicate open row and a mismatched completion review. The upgrade script is separate from the 26 Node test counts.

| D-06 observation | Exercised behavior |
| --- | --- |
| Assignment and review | Manager scope, active eligible reviewer, prior review and nonassignee override leave a task open, exact assignee review completes it |
| Repeat and reassignment | Duplicate assignment reuses an open row, repeated cancellation stays resolved, old row is visible to the current assignee under scope, explicit same-assignee restart creates a new row |
| Concurrent actions | Concurrent authorized assignee reviews append separately and exactly one completes the round. API races cover review versus reassignment, cancellation, archive, removal and account closure and check the terminal invariant for the observed order |
| Access changes | Workspace role transitions preserve review access, internal role change cancels work, removal hides history from the departed account, and account archive or closure preserves records |
| Isolation | Pre-assignment reviews and new linked scan results leave old assignment history intact. D-05 status and reporting regressions pass independently |

Race checks exercise real database transactions via concurrent HTTP requests. Each race asserts the valid outcome for its observed ordering. The run did not force both lock orderings for every pair or measure lock saturation.

## Measurement limits

The D-04 controlled benchmark was rerun as part of regression. Each of four 20-URL runs recorded 20/20/20 fetch/extract/evaluate calls on the cold path, 0/0/0 on the warm path, and 4/4/4 on the selective path. Local elapsed ranges were 578.9–712.8 ms cold, 291.4–376.8 ms warm, and 145.7–193.3 ms selective. These are small fixture measurements and support the D-04 call count observation. D-06 assignment alternatives were compared by integrity and access patterns. No assignment latency or production throughput benchmark was conducted.

## Reproduction

1. Extract the checkpoint and open `tracelink-api`. Install the existing lockfile dependencies with `npm ci` and run `npx prisma generate`.
2. Start a disposable local PostgreSQL instance. Create a clean database per test in the table below. Set `DATABASE_URL` to its loopback address, then run `npx prisma migrate deploy`. Set `TRACELINK_LIVE_TEST=0` for the transactional email harness. Run `node --test test/<file>` for each selected database.
3. On another clean database named `tracelink_d06_test_legacy`, deploy the verified D-05 checkpoint migrations using `npx prisma migrate deploy --schema <D05 schema.prisma>`. With D-06's generated client and the same URL, run `node test/review-assignment-legacy.js seed` from the D-06 API folder, run `npx prisma migrate deploy` from that folder, then run `node test/review-assignment-legacy.js verify`.
4. Inspect `verification/d06/` for test runner and migration outputs. Stop the disposable local server when finished.

| Test file | Disposable database name |
| --- | --- |
| `transactional-email.test.js` | `tracelink_d01_test` |
| `account-lifecycle.test.js` | `tracelink_d02_test` |
| `scan-authorization.test.js` | `tracelink_d03_test` |
| `cache-revalidation.test.js` | `tracelink_d04_test` |
| `manual-override.test.js` | `tracelink_d05_test` |
| `review-assignment.test.js` | `tracelink_d06_test` |

## Remaining acceptance

Kristoff's frontend integration and browser acceptance remain pending. The existing UI retains its old completion heuristic until the frontend handoff is applied. Live Redis/worker, Resend and MongoDB behavior and production-like load remain unverified in D-06. Deadlines, priorities, assignment notices and retention/disposition policy remain outside this checkpoint.

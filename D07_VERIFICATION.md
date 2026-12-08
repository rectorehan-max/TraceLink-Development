# TraceLink D-07 verification

Verification took place on 2026-12-09 (Asia/Manila) with Node.js 24.20.0, Prisma 5.22.0 and PostgreSQL 16.16. Input was the local `TraceLink-20261208_Amiel_Discrepancy06-ReviewAssignment.zip` with SHA-256 `ac31c5d799c806ee2118c153abd40931d0f8b731013a1694ca00060256fc881a`. Its CRC integrity check passed and it contained 154 files. Work used a separate extracted copy and a new loopback-only disposable PostgreSQL cluster. No production data, GitHub changes or live AI were used.

## Requirements and scope

Reviewed the corrected labeled paper's UC-06 UCFD, its corrected activity diagram, the SRS v0.3 extract (FR-2.4, FR-2.6, FR-2.7, FR-6.7, FR-7.3–7.5 and the UC-05/UC-06 tables), and D-03 and D-06 authorization and assignment records, then checked the corresponding archive routes, schema and indexes. The approved member export setting extends FR-7.5. See [WORKSPACE_PERMISSIONS.md](WORKSPACE_PERMISSIONS.md) for the role matrix, before/after source map, storage alternatives, requirements revision notes and Kristoff handoff.

## Direct API and fresh migration results

| Suite | Passed / reported | Evidence |
| --- | ---: | --- |
| D-01 transactional email | 1 / 1 | Simulated provider through auth and workspace routes |
| D-02 account lifecycle | 1 / 1 | Lifecycle and authorization integration |
| D-03 scan authorization | 8 / 8 | Ordinary/internal roles, scope and archived behavior |
| D-04 cache/revalidation | 6 / 6 | Selective processing, retries, cache isolation and controlled workload |
| D-05 manual override | 4 / 4 | Review, effective statuses, filters and export |
| D-06 assignment lifecycle | 6 / 6 | Lifecycle, cancellation on eligibility loss, concurrency |
| D-07 workspace policy | 6 / 6 | Five groups and their parent |
| **Total** | **32 / 32** | Node runner includes parent tests. Zero failed or skipped. |

Each of the seven databases applied 21 migrations. Evidence is in [verification/d07](verification/d07/), with a migration log and test log for each suite. D-02 emitted its queue-mock circular-dependency warning and passed. Offline npm install lacked a cached tarball, so verification copied existing local dependencies from the D-06 working copy whose backend lockfile matched exactly and regenerated Prisma Client from the D-07 schema. No dependency metadata changed.

D-07 exercises literal/default settings, rejected invalid input, role and tenant isolation, personal and second-workspace upload/start, first-workspace denial, cache listing and stale marking, retry/revalidation denial and preview, CSV/XLSX permissions, archived policies, assignment eligibility and pause/re-enable, and concurrent policy changes versus review, assignment and scan admission. Concurrency cases allow either valid serialization and verify the recorded outcome for the ordering observed. Regression suites exercise allowed retry/revalidation, cache reuse and lifecycle operations.

The upgrade log shows 20 D-06 migrations followed by one D-07 migration. The SQL assertions verified both pre-existing workspaces received all four true defaults, both owners remained members, and the archived fixture retained its archived state and timestamp. The first upgrade attempt applied the migration but psql ignored its fixture arguments. The final runs used explicit connection flags and a fresh database, and verified both fixture rows. The disposable PostgreSQL instance was stopped after verification.

## Reproduction

Use a disposable loopback PostgreSQL instance and a separate database for each suite. Read the test file's DATABASE_URL guard for the database name. Run `npx prisma generate`, `npx prisma migrate deploy`, and `node --test test/<suite>.test.js` from `tracelink-api`. Set `TRACELINK_LIVE_TEST=0`. D-07 requires `tracelink_d07_test` or a name matching its test guard.

For a legacy upgrade, deploy the verified D-06 schema and 20 migrations into a fresh disposable database. Execute `test/workspace-permissions-legacy-seed.sql` with psql and error stopping enabled. Deploy D-07 into that same database, then execute `test/workspace-permissions-legacy-verify.sql`. See the `legacy-*.log` evidence for observed results.

## Performance and acceptance limits

The D-04 controlled fixture benchmark reran four times on the D-07 schema, with 20 URLs each. Median elapsed times were 705.1 ms cold, 345.9 ms warm and 217.4 ms selective. Each round recorded 20, 0 and 4 fetch/extract/evaluate calls respectively. These measure the existing mocked cache workload. No policy storage microbenchmark or production throughput test was performed. Code and schema inspection found no per-row database lookup added to list or bulk cache paths. No production/browser, live provider, or MongoDB log-persistence acceptance was performed. Frontend integration and professional consultation on Privacy, Terms, retention and disposal remain pending.

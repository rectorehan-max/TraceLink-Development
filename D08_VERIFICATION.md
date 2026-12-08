# D-08 verification

Verified December 9, 2026 (Asia/Manila) using Node.js 24.20.0, Prisma 5.22.0 and PostgreSQL 16.16. The D-07 ZIP matched SHA-256 `89ef141d15b574da3391fdb44074960038b4b443772e50ae53dc213baa4bda36` and passed ZIP CRC validation. Eight fresh databases ran on a disposable loopback PostgreSQL cluster. Each applied 21 migrations. Dependencies came from the local D-06 working copy with the same backend lockfile. Prisma Client was regenerated.

| Suite | Passed / reported | Evidence under verification/d08 |
| --- | ---: | --- |
| D-01 transactional email | 1 / 1 | transactional-email.log |
| D-02 account lifecycle | 1 / 1 | account-lifecycle.log |
| D-03 scan authorization | 8 / 8 | scan-authorization.log |
| D-04 cache and revalidation | 6 / 6 | cache-revalidation.log |
| D-05 manual override | 4 / 4 | manual-override.log |
| D-06 review assignment | 6 / 6 | review-assignment.log |
| D-07 workspace permissions | 6 / 6 | workspace-permissions.log |
| D-08 scope reconciliation | 5 / 5 | scope-reconciliation.log |
| **Total** | **37 / 37** | Zero failed, skipped or cancelled |

Counts include Node test runner parent entries. D-03, D-06 and D-07 restore calls use the confirmed restore request contract. D-08 covered role denial, missing and stale timestamps, incorrect password, concurrent restore, archived edit/revoke/transfer denial, scoped Analytics with original technical failure after override, scoped ticket submission, assignment, concurrent escalation and receiving-role resolution. URL guard assertions used inert local inputs. D-04 reran its controlled benchmark with 20 fetch/extract/evaluate operations per cold round, zero per warm round and four per selective round. This is cache regression evidence. Analytics benchmarking is deferred to D-10.

The restricted shell denied local database connections on the first attempt. The seven original D-01–07 migration logs retain that evidence. The approved local run used the seven `_final-migrate.log` files and the D-08 migration log. Some fixtures emitted queue mock circular-dependency warnings. The suites passed.

## Reproduction

Create one disposable loopback PostgreSQL database per suite named `tracelink_dNN_test`, where NN is 01–08. Use each database in DATABASE_URL for its suite. From tracelink-api, run `npx prisma generate`, `npx prisma migrate deploy` and `node --test test/<suite>.test.js` with TRACELINK_LIVE_TEST=0. Suite names correspond to the test log names above.

## Acceptance limits

The API suites use controlled fixtures and mock provider, queue or evaluation components as applicable. Redis heartbeat discovery and API boundary errors were syntax-checked and reviewed. Live Redis acceptance for heartbeat changes and end-to-end browser checks are pending. MongoDB persistence, live AI and production data were outside verification. Transport DNS binding remains open architecture work. Kristoff owns frontend integration, including Fresh Links parity and production demo selector exclusion. Kurt owns acceptance. D-09 and D-10 have not begun.

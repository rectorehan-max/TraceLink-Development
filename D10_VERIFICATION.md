# D-10 verification

The input archive `TraceLink-20261209_Amiel_Discrepancy09-ArchitectureAlignment.zip` matched SHA-256 `7c625abd875d79b6ddb387a17d91a292729619d64156e1dc47fd1e8b3349adf0`. All 237 entries passed ZIP CRC inspection. D-09 architecture, requirements traceability, checklist, changelog and prior evidence informed the implementation.

## Test and schema checks

| Suite | Node runner results |
| --- | ---: |
| D-01 Transactional email | 1/1 |
| D-02 Account lifecycle | 1/1 |
| D-03 Scan authorization | 8/8 |
| D-04 Cache revalidation | 6/6 |
| D-05 Manual override | 4/4 |
| D-06 Review assignment | 6/6 |
| D-07 Workspace permissions | 6/6 |
| D-08 Scope reconciliation | 5/5 |
| Cumulative D-01–08 | 37/37 |
| D-09 Mongo logger contract | 3/3 |
| D-10 Cohort, benchmark, lock and freshness | 5/5 |

Node counts include parent entries. Each D-01–08 and D-10 test database applied all 21 migrations. A second D-10 database applied all 21 for the weighted candidate. The Prisma Client came from a dependency tree with a matching lockfile. Its schema matched the Prisma-formatted D-10 source schema. The Prisma database diff was empty, and the fresh PostgreSQL catalog export passed all ten inherited SQL checks. The original D-09 evidence remains in place. D-04 repeated 20 cold, 0 warm and 4 selective operations in each of fetch, extraction and evaluation across four rounds. Circular-dependency warnings came from the queue stubs.

The new fixture checks first-page and job caps, duplicate and invalid IDs, same-identity unavailable responses, missing authentication, platform role rejection, archived member read authorization, membership removal, revalidation and failed-partial coverage, unchecked and duplicate-result suppression and checked UNKNOWN. It checks status precedence by review ID with out-of-order timestamps. The benchmark compares checked outputs during every measured load. The TTL fixture runs the production cache predicates against a controlled clock and in-memory database adapter. The lifecycle test applies the real shared advisory lock to independent callbacks with a synthetic 30 ms hold.

## Reproduction and pending acceptance

See `verification/d10/run.ps1`, using the workspace layout and local prior dependency tree recorded there. For a new isolated host, install only the locked dependencies, generate Prisma Client from this archive, set up a fresh trusted loopback test cluster and point the runner's dependency and cluster paths to those copies. Run `summarize-benchmark.py` to extract the complete raw CSV. The D-09 fixtures use a separate local database per suite. The scripts reject unsupported D-10 database names and the runner uses test configuration.

Browser wiring and acceptance, deployed environment and production bundle/demo checks, live Redis worker/heartbeat and interruption recovery, live Mongo persistence and expiry, external email delivery, deployed DNS/egress checks, external AI/provider usage and legal/retention approval remain pending. The paper and original SRS are reference documents for the later team revision. The D-10 package is a backend checkpoint for that handoff.

# D-09 Verification

Verified December 9, 2026 (Asia/Manila) from the local D-08 ZIP. The SHA-256 matched the handoff. ZIP CRC and member inventory were validated independently. All entries from the verified D-08 baseline are preserved byte-for-byte except the cumulative changelog. D-09 adds documentation, verification evidence and a frontend environment example. Runtime source is unchanged.

## Prior evidence and independent rerun

D-08 reported 37/37 Node test results and 21 migrations across eight disposable PostgreSQL databases. Its eight runner logs and successful migration logs are retained under `verification/d08/`. The earlier failed migration attempts there document local connection restrictions. D-09 independently applied all 21 migrations to each of eight freshly created loopback databases on PostgreSQL 16.16. It regenerated Prisma Client 5.22.0 from the exact extracted schema using dependencies from a local copy with a matching backend lockfile. Node was v24.20.0. The sandbox denied the loopback connection and the independent run used the approved local connection.

| Baseline suite | D-08 reported | D-09 independently passed | D-09 log stem |
| --- | ---: | ---: | --- |
| D-01 Transactional email | 1 | 1 | transactional-email |
| D-02 Account lifecycle | 1 | 1 | account-lifecycle |
| D-03 Scan authorization | 8 | 8 | scan-authorization |
| D-04 Cache and revalidation | 6 | 6 | cache-revalidation |
| D-05 Manual override | 4 | 4 | manual-override |
| D-06 Review assignment | 6 | 6 | review-assignment |
| D-07 Workspace permissions | 6 | 6 | workspace-permissions |
| D-08 Scope reconciliation | 5 | 5 | scope-reconciliation |
| Total | 37 | 37 | run-status |

Counts include Node runner parent entries. All suites had zero failures, skips and cancellations. D-04 reproduced fixture counts of 20/0/4 fetch, extract and evaluate operations per cold/warm/selective round respectively. Circular-dependency warnings arose in mocked queue fixtures. The suite evidence is under `verification/d09/`, alongside migration logs and input hashes. Live mode was disabled.

## New D-09 checks

- Prisma `migrate diff --from-url … --to-schema-datamodel prisma/schema.prisma --script --exit-code` returned exit 0 and an empty migration.
- PostgreSQL schema-only export from the D-08 regression database contains 16 application tables plus the migration ledger, 33 foreign keys and 37 explicit CREATE INDEX statements. Primary-key indexes are implicit in their constraints. Ten targeted checks on the actual schema export passed, including assignment partial uniqueness and state checks that require SQL inspection beyond Prisma's diff. See `postgresql-schema.sql` and `catalog-checks.log`.
- Three standalone Node tests passed for the Mongo logger contract covering four collection definitions, required fields, allowlisting, identifier representation, sanitization, fake insertion and disabled mode. See `logger-contract.test.cjs` and its run log. TTL and secondary index definitions were inspected in source. A real server deployment and expiry cycle were outside the run.

## Requirements and diagram evidence

The exact latest paper and SRS names were found in Downloads with a space before `(1)`. The local corrected/labeled paper matches both Downloads copies byte-for-byte. Seven UCFD tables and paper test case tables were extracted as text. Activity Figures 3–9 and Figures 10–15 were inspected as actual embedded diagrams in both papers. Figure 27 was inspected in the latest paper and was absent in the corrected/labeled paper. The corrected Figure 14 and latest Figure 14 depict different revisions. Input and embedded-image fingerprints are in `requirements-evidence.log`.

Reference material includes four corrected activity DOT files (UC-03/04/06/07), high-level UCD DOT, runtime architecture draw.io files, relational DBML/SQL and MySQL Workbench files, and NoSQL JSON/DMM. Historical models are design evidence. Exact editable authorship files were not identified for the embedded granular UCD, each of the three published C4 figures or every original activity diagram. The availability of an editable related model does not establish that it exactly reproduces an embedded figure. Story workbook and test workbook sheets were inspected for identifiers and revision status. The user-story workbook labels 26 retained and 72 proposed stories. The proposed story revisions require team validation.

## Acceptance still pending

Browser workflows and UI parity, production build demo exclusion, hosted Railway/Vercel deployment, real Resend delivery, Redis queues and heartbeat lifecycle, live Mongo persistence and TTL enforcement, and external AI/provider usage are pending. Legal/retention policy, DNS binding and egress, atomic queue recovery, shared lifecycle lock contention, and cross-job Analytics benchmarking remain deferred. D-10 implementation did not begin.

# Operator escalation alignment verification

The final API was verified with Node 24.20.0, Prisma 5.22.0 and PostgreSQL 16.16. Nine clean databases on a dedicated loopback cluster each applied 24 migrations. A separate populated fixture database started from the exact 23-migration Test 5 baseline.

## Cumulative regression

| Suite | Passing entries | Parent entries included |
| --- | ---: | ---: |
| D01 Transactional email | 1/1 | 0 |
| D02 Account lifecycle | 1/1 | 0 |
| D03 Scan authorization | 9/9 | 1 |
| D04 Cache revalidation | 6/6 | 1 |
| D05 Manual override | 4/4 | 1 |
| D06 Review assignment | 7/7 | 1 |
| D07 Workspace permissions | 6/6 | 1 |
| D08 Scope and Operator escalation | 8/8 | 1 |
| D09 Logger contract | 3/3 | 0 |
| D10 Cohort analytics | 5/5 | 1 |
| Total | 50/50 | 7 |

There were 43 leaf test entries and seven parent entries. The four ticket subtests are included in D08. Assertions cover ordinary Operator submission and Support triage, Admin-only escalation, invalid roles or sessions, requester and workspace isolation, rejection of the retired forwarding route, and correlation propagation. The direct submission race returned one 201 and one 200 for a single ticket and emitted one escalation event. Each duplicate Support escalation and Admin resolution race returned one 200 and one 409. The suite exercises the Express API using disposable accounts and fixture data.

## Upgrades, schema and logs

- Populated Test 5 upgrade applied migration 24. The open and assigned Operator tickets moved to Admin with a timestamp and system reason. The resolved Operator, prior Operator-to-Admin and ordinary tickets retained their pre-upgrade values. The database rejected an attempt to return an active row to the Operator destination.
- Prisma schema diff was empty. All 18 catalog checks passed, including four new checks for the unique requester key and escalation invariants. The PostgreSQL catalog dump covers the database-only constraints.
- The logger contract passed 3/3, included in the cumulative count. D08 observed the ticket event before optional persistence and verified its request correlation ID. Persistent MongoDB delivery was outside this disposable run.
- The Test 5 archive verified at 319 CRC-clean entries. The cumulative package retains all prior paths, migrations, logs, lockfiles and environment examples. See the companion package hash in the delivery message.

Run logs and scripts are under [verification/operator-alignment](verification/operator-alignment). [Run status](verification/operator-alignment/run-status.log) lists migration and test exit codes. See the [targeted API log](verification/operator-alignment/scope-reconciliation.log), [populated upgrade log](verification/operator-alignment/populated-upgrade.log), [catalog checks](verification/operator-alignment/catalog-checks.log), [Prisma diff](verification/operator-alignment/prisma-diff.log) and [logger contract](verification/operator-alignment/logger-contract.log).

## Reproduction and limits

Generate Prisma Client from the packaged schema using the unchanged locked dependencies. Use a dedicated PostgreSQL 16 cluster on loopback port 55462 with statement duration logging. Set TRACELINK_OPERATOR_ALIGNMENT_PG_PORT to 55462 and TRACELINK_OPERATOR_ALIGNMENT_PG_LOG to its log path. Run `verification/operator-alignment/run.ps1`. For the populated check, run `run-upgrade.ps1 -Test5Api <verified Test 5 API directory>` against the same disposable cluster.

The run used simulated email, controlled queues and documents, and local fixtures. Cumulative API and database verification is complete. Integrated browser acceptance remains with Kurt after Kristoff wires the two Operator paths. Rehan has exact paper replacements in the handoff. Node emitted existing circular dependency warnings from the scope test's queue stub. Frontend runtime, production data, live providers, and external notifications were outside verification.

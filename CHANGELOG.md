# Changelog

## Post-D10 Operator escalation alignment — 2026-12-10

- Let active Platform Operators submit ordinary requests to Support or directly escalate their own technical incidents to System Administrator with justification and requester-scoped idempotency.
- Restrict escalation reception and resolution to System Administrator. Keep ordinary ticket triage, assignment, resolution and escalation to Admin with IT Support. Remove the legacy Operator forwarding route.
- Reroute unresolved Operator escalations with a system migration record and preserve historical resolutions and handoffs.
- Add ADR 084, cumulative verification evidence, updated integration and Test 6 checklists, and exact UC-07, UCD, activity diagram and SRS replacement guidance.

## Post-D10 Test #5 corrections — 2026-12-09

- Apply workspace-specific Owner delegation and cancel newly ineligible open assignments with history.
- Require email invitations and matching recipient acceptance. Retire the legacy direct membership route with HTTP 410.
- Add the Operator-to-System-Admin handoff for role-routed technical tickets and preserve both escalation steps.

## 2026-12-09 · Discrepancy 10

- Add a bounded, authorized cross-job checked Analytics API using grouped PostgreSQL results and a repeatable-read snapshot.
- Record cohort parity, loopback benchmarks, cache freshness boundaries, verification evidence and the frontend and paper handoff.

## 2026-12-09 · Discrepancy 09

- Reconciled source, PostgreSQL schema and requirements from the verified D-08 checkpoint. Added proposed diagram revisions, requirements traceability and ADR-072–076.
- Independently passed 37 cumulative Node runner results, applied 21 migrations to each of eight fresh databases and found no Prisma schema diff.
- Added catalog and logger checks, a frontend environment example and verification logs. Runtime code is unchanged.

## 2026-12-09 · Discrepancy 08

- Confirm workspace restoration using the current password and the archive timestamp. Serialize workspace details and invitation revocation with lifecycle operations and guard ownership transfer.
- Add authorized per-job Analytics with explicit checked coverage, original and effective statuses, findings, evaluation labels and automated failure types.
- Serialize ticket creation and transitions with account lifecycle checks, retain receiving-role escalation rules, and emit successful escalation audit events after commit.
- Use incremental heartbeat reads, add stable API-boundary error codes and restrict private URL overrides to explicit development or test modes.
- Record Fresh Links parity requirements, frontend API integration and paper updates in the D-08 handoff.

## 2026-12-09 · Discrepancy 07

- Added workspace member action flags and owner-only settings, with scope checks for submit, refresh, review and export.
- Preserved scoped archived reads, protected assignments and recorded legacy migration checks. See WORKSPACE_PERMISSIONS.md and D07_VERIFICATION.md.

## 2026-12-08 · Discrepancy 06

- Persist assignment rounds and record reassignment, cancellation and completion history.
- Complete an open task atomically with the exact authorized assignee review. Preserve D-05 effective status and report behavior.
- Release ineligible work during membership/account transitions and retain archived workspace history for scoped reads.
- See [REVIEW_ASSIGNMENT.md](REVIEW_ASSIGNMENT.md) and [D06_VERIFICATION.md](D06_VERIFICATION.md) for the API, migration and acceptance evidence.

## 2026-12-08 · Discrepancy 05

- Use the latest review for scoped result lists, detail, status filters, whole-job summaries and CSV/XLSX downloads. Preserve original technical findings and expose both status breakdowns.
- Include latest review provenance in downloads and log successful generation using the existing export action. Preserve automated cache, revalidation, operations and assignment semantics.
- Add direct API and PostgreSQL verification, lookup-plan SQL and the frontend and paper handoff in [MANUAL_OVERRIDE.md](MANUAL_OVERRIDE.md).

## 2026-12-08 · Discrepancy 04

- Added administrator-only retry and revalidation and scoped SEO revalidation. A preview reports eligible and reusable rows, and a linked follow-up processes eligible URLs from a job or one selected row.
- Preserved job and review history, excluded fresh and permanently failed rows, bounded retries, and blocked overlapping selective work in the same cache scope.
- Retained cache-first execution, preserved significant trailing slashes, and required matching evaluation criteria and mock evaluator provenance before reusing an evaluation.
- Added disposable PostgreSQL acceptance tests, controlled workload measurements and frontend integration notes in [CACHE_REVALIDATION.md](CACHE_REVALIDATION.md).

## 2026-12-08 · Discrepancy 03

- Restricted ordinary scan, batch, result, export, review and cache routes to active SEO accounts with personal or workspace access. Kept platform administrator diagnostics and existing internal operations guards.
- Serialized scan writes with account lifecycle, membership changes and workspace archive. Kept archived workspace history accessible to authorized members and blocked new scan-related writes.
- Added direct API role, scope, archive, retry and concurrency coverage, plus a reproducible membership lookup plan. Recorded D-01 and D-02 regression results and Kristoff's UI handoff in [SCAN_AUTHORIZATION.md](SCAN_AUTHORIZATION.md).

## 2026-12-08 · Discrepancy 02

- Added transaction-protected archive, administrator-assisted restoration, and terminal de-identified closure. Removed the former account-closing path that cascaded deletion through solo workspaces and personal scan batches.
- Added password confirmation for platform account administration and ownership transfer. Protected shared ownership and the last active administrator. Active scans and unresolved support assignments block deactivation, and open review assignments are released.
- Revoked sessions, reset links, and applicable pending invitations. Added post-commit Resend notifications and security events.
- Added account lifecycle indexes, PostgreSQL regression tests, and API and policy notes in [ACCOUNT_LIFECYCLE.md](ACCOUNT_LIFECYCLE.md).

## 2026-12-08 · Discrepancy 01

- Added configurable Resend transactional sending for password resets and workspace invitations, alongside local console mock and disabled modes.
- Preserved response shapes and existing frontend link formats. The invitation response still provides a manual join code, including after provider rejection.
- Added a database-backed reset cooldown, serialized token consumption and issuance with account changes, revoked sessions following resets, and bounded recovery and invitation request rates. Serialized invitation issuance and acceptance per workspace.
- Added isolated backend retests and setup instructions. Uses the existing Prisma migrations and both existing dependency lockfiles.

## D-07 — Workspace Permission Settings (2026-12-09)

- Added owner-edited, default-on member settings for initial scans, repeat scan actions, manual reviews and exports.
- Shared the existing lifecycle lock for policy changes and write admission. Open review assignments pause and resume with the current policy.
- Added workspace capability responses and a frontend handoff in WORKSPACE_PERMISSIONS.md.

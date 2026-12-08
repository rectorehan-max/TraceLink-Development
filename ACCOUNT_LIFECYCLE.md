# Discrepancy 02 — Account Lifecycle

## API handoff for Kristoff

Paths below are relative to `/api`. Send the current session as a bearer token and use JSON request bodies. Treat passwords as ephemeral input.

| Endpoint | Request | Success |
| --- | --- | --- |
| `POST /auth/me/archive` | `{ "password": "…" }` | 204. Clear local authentication. An administrator can restore the account. |
| `DELETE /auth/me` | `{ "confirm": "DELETE", "password": "…" }` | 204. Clear local authentication. The account is permanently ineligible for restoration. |
| `PATCH /admin/users/:userId` | `{ "accountStatus": "ACTIVE", "password": "…" }` to restore. Role and other status edits also require the administrator's password. | 200 with `{ user }`. Target status or role changes invalidate its existing credentials. |
| `POST /workspaces/:workspaceId/transfer` | `{ "userId": 42, "password": "…" }` | 200 with `{ workspaceId, ownerId, formerOwnerRole: "MEMBER" }`. The target must be an active member. Transfer can also resolve ownership of an archived workspace. |

Display the backend's error message and handle `409` codes `TRANSFER_OWNERSHIP_REQUIRED`, `LAST_ACTIVE_ADMIN`, `ACTIVE_SCAN`, `ACTIVE_SUPPORT_ASSIGNMENT`, and `ACCOUNT_DELETED`. The transfer response for the blocker includes up to 25 workspace IDs and names. After transfer, retry the requested lifecycle action. Preserve the form on an incorrect-password response (401), and clear stale authentication when the response requests a new sign-in. The confirmation limit is 10 attempts per account per minute per API process (429 with `Retry-After`). Admin-only requests also enforce the active platform administrator role. Use `GET /admin/users?status=ARCHIVED` for discovery. Deleted accounts may be listed for history.

## State and data

- Archiving preserves the profile, password and workspace memberships. Restore enables a fresh login with the existing credentials. It does not re-enable old sessions, reset links, pending invitations, or released review assignments.
- Closing replaces the name and email, disables the password and email verification, and clears the internal role. The stable account ID remains for historical references. New registration reserves the tombstone domain. A fresh registration using the former email creates a distinct account.
- Shared workspace ownership must be transferred before deactivation. Closure removes ordinary memberships and archives any remaining solo workspaces in place, keeping the owner reference. Personal batches, historical scan results, reviews, tickets and other retained records remain available for policy review as applicable. The account state and status timestamp record when closure occurred. Free-text records, provider logs, old backups and copies elsewhere can still contain personal information.
- Active scan jobs initiated by the account block deactivation. Closing also checks active jobs in its remaining owned workspaces. Current review assignments are released for reassignment. Open support assignments must be resolved or reassigned. Historical review decisions retain attribution.
- D-02 adds no retention duration, scheduled purge, or permanent record-disposal workflow. Policy, terms, backup disposition and eventual permanent disposal require professional review. The existing application-wide MongoDB log settings are separate from account disposal.

## Transaction and query design

The protected API writes share a PostgreSQL transaction advisory lock across API instances. They recheck the acting session and applicable authorization inside the transaction. Closure locks the account row in the same order as the existing login and reset flows, and verifies the password hash still matches the one used for confirmation. Admin role/status changes, transfer, membership and invitation creation or acceptance, scan start/retry, and assignment creation participate in the lock. Database clients that bypass these routes must coordinate writes before managing production accounts.

Active-admin, active-job, and active-support checks select a single ID. Ownership lists are capped and use existence predicates against membership indexes. Revocation and reassignment cleanup are set-based updates. The migration adds indexes for active administrators, initiator/status lookup, and invitee revocation. Sequential plans may be cheaper on small tables. The global lock favors simple cross-entity correctness and serializes unrelated protected writes. More granular locking or serializable retries would require benchmarking and a verified lock order. No production throughput claim is made.

Existing MongoDB security logging records transition, denial and ownership events when enabled. Resend lifecycle and transfer messages are best effort after commit. Provider acceptance indicates submission. An email failure cannot roll back a committed state change. No password or token goes into a lifecycle email.

## Run the isolated tests

From `tracelink-api`, install with `npm ci`, create a fresh disposable local PostgreSQL database named `tracelink_d02_test`, and set `DATABASE_URL` to it. Keep the test database separate from all actual data. Redis and MongoDB are unnecessary for these tests.

```powershell
$env:DATABASE_URL = "postgresql://USER:PASSWORD@127.0.0.1:5432/tracelink_d02_test"
$env:TRACELINK_LIVE_TEST = "0"
npx prisma generate
npm run migrate
node --test test/transactional-email.test.js test/account-lifecycle.test.js
```

Use a fresh database on repeat runs. Tests create fixture accounts and assert that concurrent administrator archives leave one active administrator. The stub emulates Resend responses and never calls the real provider. See `TRANSACTIONAL_EMAIL_SETUP.md` for D-01 live provider and manual browser acceptance steps.

## Verification on 2026-12-08

- Prisma Client 5.22 generated successfully. All 18 migrations applied to fresh PostgreSQL 16.16.
- Both Node test suites passed. The lifecycle suite covered incorrect credentials, blocked and successful workspace transfer, active scans and support assignments, released review assignments, invalidated sessions and reset links, authorized restoration and rejected deleted-account restoration, preserved records, concurrent closure, competing administrator archives, scan submission racing archive, and ownership transfer racing the recipient's archive.
- The D-01 suite passed simulated Resend reset and invitation delivery, concurrent reset-token consumption, session revocation, invitation authorization and replay rejection, throttling, provider rejection and timeout. The unknown-message check now uses an unrecognized kind because ownership notices are enabled in D-02.
- With 10,000 synthetic accounts and scan jobs added inside a rolled-back PostgreSQL test transaction, both existence probes used their new indexes. The active-administrator probe executed in 0.038 ms with three shared buffer hits. The active-scan-by-initiator probe for an absent initiator executed in 0.036 ms with two hits. These are single cached SQL executions on local fixtures. End-to-end throughput, invitation cleanup and competing lock designs were unmeasured.
- Resend and the queue were simulated. Browser acceptance, live email delivery, MongoDB persistence, worker execution and production load were outside this verification.

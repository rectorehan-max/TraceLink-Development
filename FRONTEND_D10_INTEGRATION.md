# Frontend integration with the D-10 backend

Kristoff, 9 Dec 2026. Follows Amiel's *Frontend Integration Guide for Kristoff* (D-10).

## What this package is

- **Backend (`tracelink-api`):** unchanged from Amiel's D-10 zip (`TraceLink-20261209_Amiel_Discrepancy10-AlgorithmOptimization.zip`). No authorization, retention or cache policy was changed.
- **Frontend (`tracelink-web`):** 17 files changed so the UI uses the D-10 contracts. The design system (dark teal, panels, pills, buttons) is unchanged; new blocks reuse the existing tokens.

## Changes by work package

### WP1: sessions, auth and accounts
- **`services/api.js`:**
  - Errors now carry `code`, `correlationId` and `retryAfter`.
  - A 429 adds "Try again in N seconds"; a 5xx adds "(Reference: …)".
  - A 401 on a request that carried a password keeps the form (wrong password). `REAUTHENTICATION_REQUIRED`, or any other 401, signs out.
- **Users and access:** role and status edits ask for the admin's own password. The field appears only after a change. Plain-language messages for:
  - `LAST_ACTIVE_ADMIN`
  - `ADMIN_REAUTHENTICATION_REQUIRED`
  - `ACTIVE_SCAN`
  - `ACTIVE_SUPPORT_ASSIGNMENT`
  - `TRANSFER_OWNERSHIP_REQUIRED`
  - `ACCOUNT_DELETED`
- **Account:** archive and delete copy matches ACCOUNT_LIFECYCLE.md. Delete closes the account and keeps records de-identified; it is not recoverable. Blockers are explained.
- **Links:** after a password reset the local session is cleared too. Invitation emails are labelled "Email submitted". Invite links (`#/workspaces?invite=`) survive sign-in.

### WP2: workspaces
- **Restore** needs the owner's password and sends `expectedArchivedAt` exactly as the server returned it.
- **Transfer** needs the owner's password.
- **Archive** asks for confirmation on the page.
- **Member permissions** (new, owner only): four toggles saved with `PATCH /workspaces/:id/permissions`.
- **Conflicts:** `WORKSPACE_STATE_CHANGED` and `WORKSPACE_PERMISSION_DISABLED` reload the workspace instead of retrying.
- **Gating:** New scan hides workspaces where `capabilities.submitScans` is false. Fresh Links disables "Mark stale" when the workspace is archived or `capabilities.refreshScans` is false.

### WP3: scans and selective re-check
- **Scan results:** a "Re-check links" panel uses `GET /jobs/:id/revalidation` (preview) and `POST /jobs/:id/revalidate`. The preview explains blockers (archived, permission off, active scan, overlap, retry limit). Source and child jobs link to each other.
- **Result drawer:** "Re-check this link" sends `{ urlId }`.
- **Job inspection (admin):** retry a failed job, and preview and re-check a finished one, through `/admin/jobs/:id/...`.
- **New status:** `NOT_SELECTED` is shown as "Not re-checked".

### WP4: results, reviews, assignments
- **Results table:** shows the effective status, plus "Reviewed · was …" when a review changed it.
- **Assigned to me:** reads `status`, `resolvedAt`, `completedReviewId` and `reviewPaused`. Tabs are To review / Done / Cancelled, with cancellation reasons and a paused banner.
- **Result drawer:** shows the assignment history (latest 5 rounds). Assigning the same reviewer after completion sends `restart: true` ("Start new review round"). "Remove" is enabled only for an open round.

### WP5: analytics
- **SEO analytics:** two requests, `GET /jobs?page=1&pageSize=100` and then `GET /jobs/analytics?jobIds=` for up to 15 finished jobs, skipped when there are none.
- **Counts:** use effective statuses and checked rows. Partial and unavailable jobs are reported.
- **Fallback:** if the second request fails, the job-list figures stay visible with a warning.

### WP6: support, health, errors
- **Support queue and Escalated tickets:** reload on `TICKET_ESCALATED` / `TICKET_RESOLVED`.
- **System health:** the degraded banner names which sources are down (database, scan queue, workers).

### WP7: demo accounts
- `DEMO_PASSWORD` is read only when `import.meta.env.DEV` is true. A production build was checked: the demo password value is not in the output, and the demo panel does not render.

### Alignment pass (UI quality)
Measured and screenshotted every changed screen at the in-app pane width (~720–780px) and at 1366px. All fixes are in one block at the end of `App.css`, plus two class names:
- **Form rows** (`.inline-form`, `.user-controls`): fields share the row, so rows end flush with the panel edge and buttons stay on the same line as their fields. This affects Users and access search and edit, the workspace invite and add-member rows, and the transfer and restore rows.
- **Rows with a hint under a field** (create workspace): inputs line up at the top.
- **Summary figures** (`.stats`, used on Scan results, Analytics and Overview): when five figures wrap into rows of three, the last one spans the empty space, so borders no longer stop short.
- **Job inspection:**
  - the counts sit on one row with a single divider
  - the Actions block has spacing between the text and the button
  - no disabled button is shown when nothing qualifies
- **Results table:** Route and Note columns have a minimum width, so "Not checked" no longer wraps into tall, uneven rows.
- **Workspace list:** the name column no longer breaks each word onto its own line.
- **Member permission checkboxes:** centred on the title line.

### Test #4 defect report (Kurt, 8 Dec 2026): UI response
Checked each item against the current build, Final Paper 3 and SRS v0.3. Fixed in the UI:
- **T4-DEF-04, misaligned workspace details:** at 1280px the workspace list scrolled sideways and cut off its actions. Actions now stack in one right-aligned column, "Manage members" is shortened to "Members" (with a full accessible name), and the table padding is tightened. Both lists now fit their panel.
- **T4-DEF-04, "Assigned to me" unclear:** the page intro now says where assignments come from, what to do, and when an item moves to Done or Cancelled.
- **T4-DEF-05, misaligned support ticket fields:**
  - The New ticket form was 58px wider than its panel, because grid items kept their content width, which also caused page-level sideways scroll.
  - Side panels also started 16px lower than the main panel.
  - Both are fixed for every two-column page (Support, Reports, New scan, Workspaces).
- **T4-DEF-05, support tools:**
  - Ticket rows now show a chevron, so it's clear they open to Assign / Resolve / Escalate.
  - The Support queue intro says so.
  - Escalated tickets now show severity, issue type, workspace and opened date, like the requester's list.
- **T4-DEF-05, numbers:**
  - System Health shows each count's percentage and the URL failure rate.
  - Admin Analytics opens with an "At a glance" row (accounts by status, open escalations).
- **T4-DEF-02:** the Deleted counter is labelled "closed by their owners", and the page explains that deletion is the account holder's action (UC-01 Delete Account).

Already resolved, or not a UI fix:
- **T4-DEF-01:**
  - Password reset now exists.
  - Email verification is an open SRS item that needs backend work.
  - 2FA/MFA is in neither the paper nor the SRS.
- **T4-DEF-03:** Job inspection now has retry and re-check (D-05).
- **T4-DEF-04 RBAC:** the backend allows only the workspace OWNER to manage members or delete (`requireWorkspaceOwner`, 403 otherwise). The tester's SEO account likely owned its own workspace.
- **T4-DEF-04, Workspace Owners scanning:** UC-02 lists the SEO Specialist as the only actor, and the Workspace Owner as a stakeholder. Blocking owners would change backend authorization: team decision.
- **T4-DEF-04, "Project Manager" analytics:** the term isn't in the paper; it needs a team definition.
- **T4-DEF-06, per-actor AI usage tracker:** the paper and SRS ask for AI calls, tokens and cost recorded per batch (backend telemetry), not a per-actor view; the mock evaluator has no token data.

## Operator escalation alignment (10 Dec 2026, latest)

Backend is Amiel's `TraceLink-20261210_Amiel_PostD10-OperatorEscalationAlignment.zip` (SHA-256 `387fc291…ed8c968`), unchanged; 24 migrations. His web folder was again the unchanged original, so this package carries the integrated frontend. This section **supersedes the Platform Operator bullet in the Post-D10 section below** (ADR 083 handoff → ADR 084).

- **Platform Operator navigation:** System health, System logs, Analytics, **Report incident** and **My tickets**. The Operator "Escalated tickets" inbox and its resolve and hand-off controls are removed.
- **Report incident:**
  - **Submit to IT Support** sends an ordinary `POST /support/tickets` with the existing fields.
  - **Escalate to System Administrator** sends `POST /support/tickets/direct-escalation` and shows:
    - a technical category (Technical incident, Scan problem, Results or reports)
    - a required justification (1–2000 characters) sent as `note`
    - the fixed destination "System Administrators".
- **Idempotency:** each direct incident gets one UUID v4 `Idempotency-Key`. It's reused if the same submission is retried and replaced after success. The submit button is disabled while sending. On 409 `IDEMPOTENCY_CONFLICT` the form is kept and the user confirms "It's a new incident" to get a new key.
- **My tickets:** the requester list shows status, escalation destination (including earlier Operator routing and the system reroute date) and resolution.
- **IT Support queue:** escalation is fixed to System Administrators (no destination choice), and the queue reloads after escalating, since escalated tickets leave the ordinary queue.
- **Escalated tickets:** System Administrator only. It shows the origin ("Escalated by IT Support account N" or "Reported directly by Platform Operator account N"), the Operator justification or Support evidence, and any legacy reroute. Resolved tickets are read-only.
- **API client:** `request()` accepts extra headers; `createDirectEscalation` and `newIdempotencyKey` were added; the retired `handOffEscalation` was removed.

### Verification (10 Dec 2026, local)
- **Database:** backed up first (`db-backups/tracelink_dev-before-OperatorAlign.dump`, not in the zip). `migrate deploy` applied `20261210100000_operator_escalation_alignment` to the populated database (24 migrations).
- **Amiel's backend suites** (disposable databases): 42/42 passed across 8 files.
- **SRS API regression:** 54/54, including 12 new ADR 084 checks:
  - the Operator inbox is 403
  - direct escalation is 201 to ADMIN, and a same-key replay is 200 with the same ticket
  - a key conflict is 409, a missing justification is 400, and a non-Operator is 403
  - the Admin inbox shows the incident, and the Operator sees it under My tickets
  - Support gets 404 on direct incidents and 400 when escalating to an Operator
  - the retired forward route is 404, and the Admin resolves the incident
- **Second script:** 22/22.
- **Browser:**
  - The Operator menu shows Report incident and My tickets, with no Escalated tickets.
  - A direct escalation from the form created incident 30; an ordinary ticket went to IT Support (ticket 31). My tickets shows both.
  - The Support queue doesn't contain incident 30 and escalates only to System Administrators.
  - The Admin sees incident 30 marked as reported directly by an Operator, with its justification.
  - All five roles load every menu page without errors.
- **Frontend:** `eslint` is clean, `vite build` succeeds, and the demo password is not in the production bundle.

## Post-D10 / Test #5 corrections (10 Dec 2026)

Backend is Amiel's `TraceLink-20261209_Amiel_PostD10-Test5Corrections.zip` (SHA-256 `4e2aea4c…f051af3b`), unchanged. His web folder was identical to the original D-10 one, so this package carries the integrated frontend above, plus the following changes per `POST_D10_FRONTEND_AND_PAPER_CHECKLIST.md`.

- **Controls follow capabilities** from `GET /workspaces`:
  - New scan lists only workspaces with `submitScans`.
  - Saved batches show "Start scan" only with `submitScans`, with a reason otherwise.
  - Fresh Links "Mark stale" follows `refreshScans`.
  - The member directory follows `viewMemberDirectory`.
  - Role changes and removal follow `manageMembers`.
  - Invitations follow `manageInvitations`.
  - Assignment management follows `manageReviewAssignments`.
- **Owner delegation:**
  - In a workspace the user owns, Scan results hides "Retry scan", "Re-check links" (replaced by a note), the drawer's Manual review form and "Re-check this link".
  - Results, history, reports, export and "Assign for review" stay.
  - The signal is the re-check preview's `permissionCode` `WORKSPACE_OWNER_DELEGATION_REQUIRED`.
  - Personal scanning and other workspaces are unaffected, and "Assigned to me" is not hidden.
- **Reviewer list:** the owner is never offered (they can't receive assignments). Members are offered only while `memberCanReview` is on.
- **Email-only invitations:**
  - The invite field accepts an email address only.
  - The "Add by account ID" form is gone; direct add returns 410 `WORKSPACE_INVITATION_REQUIRED`, and the client call is removed.
  - Pending invitations show "Email submitted · waiting for them to accept"; the copy-code fallback shows only to the inviting owner.
  - The member list points to invitations.
  - The account ID card no longer says owners add you by ID.
- **Roles text:** Owner, Admin and Member descriptions follow the checklist's role table.
- **Platform Operator** (superseded by the Operator escalation alignment above):
  - "Support" is in the Operator's menu, to file and track their own tickets.
  - In Escalated tickets, an Operator can hand a ticket they didn't file to System Administrators with a note (1–2000 characters), and the inbox reloads.
  - Admins see the Operator handoff note, time and account.
  - The Operator's own tickets show why they can't hand them off.
- **Assigned to me:** new cancellation reason `ASSIGNEE_BECAME_OWNER` explained.

### Post-D10 verification (10 Dec 2026, local)
- **Database:** backed up before migrating (`db-backups/tracelink_dev-before-PostD10.dump`, not in the zip). `prisma migrate deploy` applied the 2 new migrations to the populated D-10 database.
- **Amiel's backend suites** (disposable databases): 40/40 tests passed across 8 files.
- **SRS API regression scripts:** 43/43 and 22/22, after switching their invitations to email addressing. ID-addressed invites are now refused with 400 `WORKSPACE_INVITEE_EMAIL_REQUIRED`, and unknown emails with 404 `WORKSPACE_INVITEE_UNAVAILABLE`.
- **Browser:**
  - **Workspace Owner:** New scan offers only Personal. A Demo SEO Team scan shows the owner note, no retry or re-check, no review form, and the reviewer list without the owner. Invites are email only; an unknown address shows the server message.
  - **SEO Specialist (Member):** keeps re-check and review in Demo SEO Team, with no directory or settings there.
  - **Handoff, end to end:** Support escalated ticket 16 to Operators; the Operator handed it to System Administrators with a note; it left the Operator inbox; the Admin sees both notes.
  - **All five roles:** every menu page loads without errors.
- **Frontend:** `eslint` is clean, `vite build` succeeds, and the demo password is not in the production bundle.

## Verification (9 Dec 2026, local)

- **Frontend:** `npx eslint src` is clean, and `npx vite build` succeeds.
- **Amiel's backend suites:** each was run on its own disposable database (`tracelink_d02_test` … `tracelink_d08_test`), with `TRACELINK_LIVE_TEST=0`. 37/37 tests passed across 8 files:
  - transactional-email
  - account-lifecycle
  - scan-authorization
  - cache-revalidation
  - manual-override
  - review-assignment
  - workspace-permissions
  - scope-reconciliation
- **SRS API regression scripts:** 43/43 and 22/22, after updating them to the D-10 rules (password on restore, transfer and admin edits).
- **Browser:** checked as all five demo roles; every page in each role's menu loads without errors. Exercised end to end:
  - whole-job, single-link and admin re-checks
  - a permission save
  - archive, then restore with a wrong and then the right password
  - admin edits with no password and with a wrong one
  - the invite link through sign-in

## Not done / open

- **Export button gating:** the results payload has no workspace capabilities, so the export button can't be hidden ahead of time. A member without export permission gets the server's refusal message instead.
- **Team questions still open** (from the guide):
  - retiring Fresh Links
  - terms and consent wording
  - 5-minute vs 168-hour cache freshness

## Changed files

`tracelink-web/src/`:
- `App.css`
- `App.jsx`
- `components/ResultDrawer.jsx`
- `lib/demoActors.js`
- `lib/status.js`
- `services/api.js`
- `pages/Account.jsx`
- `pages/AdminJobs.jsx`
- `pages/AdminUsers.jsx`
- `pages/Analytics.jsx`
- `pages/Escalations.jsx`
- `pages/FreshLinks.jsx`
- `pages/Health.jsx`
- `pages/ManualReview.jsx`
- `pages/ScanResults.jsx`
- `pages/SupportQueue.jsx`
- `pages/Workspace.jsx`

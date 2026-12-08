# Workspace permission settings

D-07 adds a policy to each shared workspace. An active owner who is a platform SEO user can edit it. Workspace admins retain ordinary SEO access and D-06 assignment management. Members retain scoped read access and receive the action permissions below. Workspace membership, account/session eligibility and platform role checks still apply.

| Member setting | Actions | Default |
| --- | --- | --- |
| `memberCanSubmitScans` | Upload a workspace batch and start its initial scan | true |
| `memberCanRefreshScans` | Retry, request revalidation, and mark scoped cache records stale | true |
| `memberCanReview` | Confirm or override a result and qualify for new assignments | true |
| `memberCanExport` | Generate CSV/XLSX reports | true |

Upload and initial scan start share a setting because they are two steps of the same batch workflow. Retry, refresh and cache invalidation share a separate setting because they request or prepare repeat processing. Preview, job/results/history reads and cache listing keep their scoped read behavior. An archived workspace blocks writes. Export is an on-demand read and remains subject to its own setting even when archived. Personal SEO paths retain their original owner scope. Existing D-04 platform administrator diagnostic/revalidation paths retain their distinct role checks and archive restrictions. The export setting controls the report endpoint. Members who can read results can still view the underlying data.

| Active workspace action | SEO owner | SEO workspace admin | SEO member | SEO outsider | Platform internal role |
| --- | --- | --- | --- | --- | --- |
| Read workspace scan data | Yes | Yes | Yes | 404 | 403 on ordinary SEO endpoints |
| Upload/start, retry/refresh/cache write, manual review | Yes | Yes | Per setting | 404 | 403 on ordinary SEO endpoints |
| Export CSV/XLSX | Yes | Yes | Per export setting | 404 | 403 |
| Assign/reassign/cancel | Yes | Yes | 403 | 404 | 403 |
| Edit permissions | Yes | 403 | 403 | 404 | 403 |

## API and Kristoff handoff

- `PATCH /api/workspaces/:workspaceId/permissions` accepts a JSON object containing at least one supported setting. Values must be literal booleans. Unknown keys, empty objects, arrays, null and non-Boolean values return 400 without a partial update. The response is `200 { workspace }`. Omitted settings retain their current values.
- `GET /api/workspaces` and responses that return a workspace record provide `memberPermissions` with the stored booleans and `capabilities` with effective `submitScans`, `refreshScans`, `review`, `export` and `editPermissions` booleans for the caller. Capabilities reflect the workspace policy and archive state. Individual actions can still fail on job, cache or result state.
- An unavailable scoped resource returns 404. A caller who lacks the necessary role receives 403. A disabled member action returns 403 with `code: "WORKSPACE_PERMISSION_DISABLED"`, the disabled field in `permission` and an `error` message. Archived writes return 409. Render the server message and reload the workspace list after a settings update or stale capability denial.
- `GET /api/jobs/:jobId/revalidation` adds `permissionDisabled` to the existing preview. Preview is read-only. Keep the submit action disabled when the flag is true or the workspace is archived.
- `GET /api/review-assignments` adds `reviewPaused` for open assignments that the caller cannot complete because of archive or member review policy. Display the task as read-only, with its stored status still OPEN. On re-enable, the same open round becomes actionable and records the exact qualifying review. New assignment to a restricted member returns 403 and leaves the existing assignment intact. Workspace admin/owner can still reassign or cancel on an active workspace. Existing D-06 cancellations on loss of membership or account eligibility still apply.
- Amiel owns the backend and Kristoff owns frontend integration. The current UI is preserved. No Rehan dependency.

## Storage and transaction behavior

The migration adds non-null PostgreSQL Boolean columns with true defaults on the existing workspace row. Typed columns fit a finite permission set, provide database defaults and reject nulls. JSON would require an additional shape/version convention and validation. A bitmask would hide policy from ordinary SQL and require stable bit assignments. A permission table would add a join and missing-row/default rules for each workspace. The checks use the existing workspace PK and workspace member composite PK. The caller's membership is selected with the workspace in resource and bulk cache queries, and policy evaluation adds no per-result or per-cache-row database request. Workspace listing retains the member user ID index. Existing cache scope/state indexes and D-06 review assignment indexes remain applicable. No policy index is justified because rows are already resolved by scope and identity.

Permission updates acquire the D-03 lifecycle transaction lock through `scanWrite`, recheck the active SEO session, workspace ownership and active state, then update only supplied fields. Upload, scan admission, cache writes, review and assignment changes use the same lock and read the policy before mutation. Already admitted jobs may finish. Export checks policy at request admission and generates the requested format on demand. Successful settings changes emit an existing structured system event carrying changed keys and before/after values when logging is enabled.

## Requirements and source map

| Reference | D-06 source | D-07 change |
| --- | --- | --- |
| UC-06 UCFD and SRS FR-2.4, FR-2.6, FR-2.7 | `src/routes/workspaces.js`, `src/lib/scanAuthorization.js` | Owner-only edit, validation, scoped effective capabilities, archive gating |
| UC-02/04 and FR-3.1–3.2, FR-4.1, FR-6.5, FR-6.7 | `src/routes/batches.js`, `src/routes/scan.js`, `src/routes/cache.js` | Separate initial and repeat scan capability checks |
| UC-05 and FR-7.3–7.5 | `src/routes/scan.js`, `src/routes/workspaces.js`, `src/lib/reviewAssignment.js` | Gate review and new assignment eligibility, derive pause from current state, gate on-demand export |
| ERD and migration | `prisma/schema.prisma` and 20 baseline migrations | Four workspace attributes, forward migration 21, existing membership and review relations |

Paths are relative to `tracelink-api`. The SRS v0.3 extract at `tracelink_work/merge_s.txt` entries 143, 179, 206 and 209 distinguishes owner-edited scan/review settings from the CSV/XLSX requirement. The member export setting is an approved extension. For the next documentation revision, add Edit Workspace Permissions under Manage Workspace in the UCD, add policy edit, deny and notification/refresh paths to UC-06, and describe review pause and separately scoped export in UC-05. Expand FR-2.4 with the four settings and default-on values, update FR-7.4 for eligibility and pause/resume, and add export authorization to FR-7.5. Add the four Boolean attributes to Workspace in the ERD. The original requirements artifacts remain the reference baseline.

Privacy, Terms, retention and disposal are pending professional consultation. D-07 adds no automatic purge.

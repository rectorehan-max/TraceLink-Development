# TraceLink post-D10 frontend and paper implementation contract

Use alongside the cumulative D10 frontend and paper checklist. This checklist incorporates Test 5 workspace and invitation corrections and the final Operator escalation decision.

| Active shared workspace operation | Owner | Workspace Admin | Member |
| --- | --- | --- | --- |
| Read workspace scans, results, history and analytics | Yes | Yes | Existing read scope |
| Upload and start | Delegate | Yes | Submit toggle |
| Retry, revalidate, mark cache stale | Delegate | Yes | Refresh toggle |
| Perform manual review or receive assignments | Delegate | Yes | Review toggle and active eligibility |
| Manage review assignments | Yes | Yes | No |
| Export | Yes | Yes | Export toggle |
| View directory | Yes | Yes | No |
| Invite, revoke, remove, change membership roles | Yes | No | No |
| Edit workspace, change permissions, transfer, archive, restore, delete | Yes, with lifecycle checks | No | No |

Kristoff should drive controls from each workspace's role, status, and capabilities in GET /workspaces. The response includes submitScans, refreshScans, review, receiveReviewAssignments, manageReviewAssignments, viewMemberDirectory, export, manageInvitations, manageMembers, editSettings, editPermissions, transferOwnership, archive, restore and delete. Lifecycle actions still require the existing confirmations and dependency checks. Archived workspaces preserve scoped history, directory and eligible export. Show Restore to the Owner. Keep owner navigation focused on monitoring, results, reports, review assignment management and workspace administration. Keep personal scan and review navigation available. Assigned to Me spans eligible memberships in other workspaces and preserves scoped history under the existing history rules. Do not hide Assigned to Me globally based on ownership of any workspace.

Send POST /workspaces/:workspaceId/invitations with email. Show pending delivery and recipient acceptance through POST /workspace-invitations/accept. Existing client copy-code fallback is owner-only. Keep member role changes in the membership endpoint after acceptance.

## Kristoff's ticket screens

- Platform Operator navigation includes **Report Incident** and **My Tickets**. Remove the Operator Escalated Tickets inbox and all receive, assign, forward and resolve controls. Restrict Support Queue to IT Support and Users and Access to System Administrator.
- **Report Incident** offers **Submit to IT Support** (ordinary `POST /api/support/tickets`) and **Escalate to System Administrator** (direct `POST /api/support/tickets/direct-escalation`). The ordinary path uses the existing fields. The direct path shows a technical issue category and a required 1–2000 character justification, supplied as `note`. Display System Administrator as the fixed destination.
- For a direct submission, generate one UUID v4 `Idempotency-Key` and reuse it for the same incident after a timeout. Disable repeated clicks while the request is pending. A 201 creates the ticket and a 200 replay returns that same record. On a conflicting key, keep the form data and ask the user to confirm a new submission.
- **My Tickets** uses `GET /api/support/tickets` and `GET /api/support/tickets/:ticketId`. Display current status, escalation destination when present, and resolution. Historical tickets may show a legacy Operator destination or a system reroute. Refresh after creation and when reopening the list.
- **IT Support** uses the ordinary queue and keeps Assign and Resolve for ordinary tickets. Unresolved tickets can use **Escalate to System Administrator**, with required evidence and fixed `toRole: "ADMIN"`. After escalation, refresh the ordinary queue. On a 409, refresh state.
- **System Administrator** is the only role with **Escalated Tickets** and **Resolve Escalated Ticket**. Use `GET /api/support/escalations` and `PATCH /api/support/escalations/:ticketId/resolution`. Show both origins in the same queue and keep terminal tickets read-only.
- Use [the API contract](OPERATOR_ALIGNMENT_CORRECTION_REPORT.md#api-contract) for sample payloads and request IDs.

| Response code | Meaning |
| --- | --- |
| 403 WORKSPACE_OWNER_DELEGATION_REQUIRED | Owner attempted an operational action or was selected as assignee |
| 403 WORKSPACE_PERMISSION_DISABLED | Member action toggle is off |
| 403 WORKSPACE_OWNER_REQUIRED | Owner-only settings or membership operation |
| 403 WORKSPACE_DIRECTORY_ROLE_REQUIRED | Directory requires Owner or Workspace Admin |
| 403 REVIEW_ASSIGNMENT_MANAGER_REQUIRED | Assignment mutation requires Owner or Workspace Admin |
| 409 WORKSPACE_ARCHIVED | Workspace is read-only |
| 409 WORKSPACE_STATE_CHANGED | Reload after a concurrent role or state change |
| 410 WORKSPACE_INVITATION_REQUIRED | Switch legacy direct-add to email invitation |
| 400 WORKSPACE_INVITEE_EMAIL_REQUIRED | Supply email addressing only |
| 404 WORKSPACE_INVITEE_UNAVAILABLE | No eligible recipient account |
| 400 INVALID_DIRECT_ESCALATION | Supply the required justification and UUID v4 key, with incident fields only |
| 400 INVALID_TICKET_CATEGORY or INVALID_TICKET_WORKSPACE | Check incident category, severity and workspace scope |
| 400 INVALID_SUPPORT_ESCALATION | Supply the Admin destination and an evidence note |
| 409 IDEMPOTENCY_CONFLICT | This key already identifies a different submission |
| 409 TICKET_ESCALATED or TICKET_RESOLVED | Refresh current ticket state |

Failed invitation acceptance returns generic 404 with INVALID_OR_EXPIRED_INVITATION for unusable tokens. Out-of-scope IDs remain unavailable. Revalidation preview exposes permissionDisabled and permissionCode. Assignment history can include cancellation reason ASSIGNEE_BECAME_OWNER.

## Rehan’s UCFD, UCD, SRS and activity updates

Use separate Workspace Owner and Workspace Admin actors throughout. In UC-02 limit shared submission to Admin and eligible Member. In cache and recheck flows show Owner delegation. In results and manual review flows distinguish review management from performing a review. In UC-06 make membership, invitations, permission toggles, settings and lifecycle Owner-only. Model email invitation, recipient acceptance and expiry or revocation, with no direct membership creation. Show ownership transfer cancelling the new Owner's open tasks and keeping history. For UC-07 use the exact UCFD, UCD, activity diagram and SRS replacements in the [team handoff](OPERATOR_ALIGNMENT_TEAM_HANDOFF.md#rehan--exact-uc-07-replacements-for-ucfd-v5). For DEF04 use plain terms such as scan result, manual review and recheck while keeping existing API enum values.

# TraceLink Test #5 implementation contract

Use alongside the cumulative D10 frontend and paper checklist. This checkpoint supersedes its workspace role, invitation and ticket handoff wording.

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

Send POST /workspaces/:workspaceId/invitations with email. Show pending delivery and recipient acceptance through POST /workspace-invitations/accept. Existing client copy-code fallback is owner-only. Keep member role changes in the membership endpoint after acceptance. Platform Operator can open their own support ticket and track it through /support/tickets. On a ticket in their escalation inbox, PATCH /support/escalations/:ticketId/escalation with toRole ADMIN and a nonblank note up to 2000 characters. Refresh both receiving queues after transfer. System Admin uses the existing receiving-role resolution endpoint.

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
| 400 INVALID_OPERATOR_HANDOFF | Supply the Admin destination and a valid note |
| 403 TICKET_SELF_ESCALATION_FORBIDDEN | Another Operator must handle the requester's handoff |
| 409 TICKET_ESCALATED or TICKET_RESOLVED | Refresh ticket state after handoff or resolution |

Failed invitation acceptance returns generic 404 with INVALID_OR_EXPIRED_INVITATION for unusable tokens. Out-of-scope IDs remain unavailable. Revalidation preview exposes permissionDisabled and permissionCode. Assignment history can include cancellation reason ASSIGNEE_BECAME_OWNER.

## Rehan’s UCFD, UCD, SRS and activity updates

Use separate Workspace Owner and Workspace Admin actors throughout. In UC-02 limit shared submission to Admin and eligible Member. In cache and recheck flows show Owner delegation. In results and manual review flows distinguish review management from performing a review. In UC-06 make membership, invitations, permission toggles, settings and lifecycle Owner-only. Model email invitation, recipient acceptance and expiry or revocation, with no direct membership creation. Show ownership transfer cancelling the new Owner's open tasks and keeping history. In UC-07 keep Platform Operator, Support Staff and System Administrator separate. Show an Operator filing a ticket as requester or handing off an existing technical escalation as receiving role. Align SRS requirements, use-case associations and the matching activity swimlanes to those flows. For DEF04 use plain terms such as scan result, manual review and recheck while keeping existing API enum values.

# TraceLink Operator escalation handoff

| Internal operation | System Administrator | IT Support | Platform Operator |
| --- | --- | --- | --- |
| Monitor application, database, queue and worker health | Yes | Yes | Yes |
| Submit ordinary ticket and track own tickets | Yes | Yes | Yes |
| Create own direct technical escalation | No | No | Yes |
| View ordinary Support Queue and triage, assign or resolve ordinary tickets | No | Yes | No |
| Escalate an unresolved ordinary ticket to System Administrator | No | Yes | No |
| Receive and resolve escalated tickets | Yes | No | No |
| Manage platform accounts, roles and status, and restore archived accounts | Yes | No | No |
| Inspect administrative scan jobs, revalidate, run integrity checks or read security events | Yes | No | No |
| Read operational system, processing and AI event logs when configured | Yes | No | Yes |

The My Tickets scope uses the signed-in requester ID. Account management requires the System Administrator platform role. The workspace-role matrix and email-only invitation contract are in the [frontend checklist](POST_D10_FRONTEND_AND_PAPER_CHECKLIST.md).

```mermaid
flowchart TD
    R[Signed-in requester] --> O[Submit ordinary ticket]
    P[Active Platform Operator] --> O
    P --> D[Escalate own technical incident with justification]
    O --> S[IT Support Queue: Open or Assigned]
    S --> Q{Support can resolve?}
    Q -->|Yes| SR[Support resolves]
    Q -->|No, record evidence| A[System Administrator Escalated Tickets]
    D --> A
    A --> AR[System Administrator resolves]
    O -.-> M[Requester tracks their own ticket in My Tickets]
    D -.-> M
    SR -.-> M
    AR -.-> M
```

## Amiel — backend

Use the [correction report](OPERATOR_ALIGNMENT_CORRECTION_REPORT.md) for the complete API contract. Coordinate migration 24 and backend deployment in the same release window.

## Kristoff — frontend

Use [the updated integration checklist](POST_D10_FRONTEND_AND_PAPER_CHECKLIST.md). The Operator has Report Incident and My Tickets. Both submission modes are available on Report Incident. System Administrator has Escalated Tickets and its resolution action.

## Rehan — exact UC-07 replacements for UCFD v5

In Table 9, retain the title and stakeholders. Keep the existing health, Users and Access, integrity, and log workflows. If a log association includes both types, label security events Admin-only and operational system, processing and AI event logs Admin or Operator when configured. Replace the ticket-related text in the following fields.

| Field | Replacement text |
| --- | --- |
| Scenario | A signed-in requester submits and tracks an ordinary support ticket. An active Platform Operator may submit an ordinary ticket to IT Support or directly escalate their own technical incident to the System Administrator with justification. IT Support triages, assigns and resolves ordinary tickets and escalates unresolved tickets to the System Administrator. Only the System Administrator receives and resolves escalations. Platform health monitoring and administrative functions follow the role assignments in UC-07. |
| Triggering Event | A requester selects Submit Ticket or My Tickets, a Platform Operator selects Report Incident, or an authorized internal actor opens their assigned operations queue or administrative function. |
| Brief Description | TraceLink routes ordinary tickets to IT Support for triage, assignment and resolution. IT Support can escalate an unresolved ticket to the System Administrator with supporting evidence. An active Platform Operator can create and directly escalate their own technical incident with a required justification. All escalations enter the System Administrator queue for resolution. Each requester can track their own tickets. |
| Related Use Cases | Submit and Track Own Ticket, Triage and Resolve Ordinary Ticket, Escalate Unresolved Ordinary Ticket to System Administrator, Directly Escalate Own Technical Incident, Receive and Resolve Escalated Ticket, Monitor System and Worker Health, Manage Platform User Accounts and Roles, Verify Stored Data Integrity, Review Structured System and Security Logs. |
| Preconditions, ticket clauses | The requester has an active account and valid session. Any attached workspace must be one the requester belongs to. Direct escalation requires the active Platform Operator role, an incident in an allowed technical category and a justification. Support may act on unresolved ordinary tickets. Receiving and resolving escalations requires the System Administrator role. |
| Postconditions, ticket clause | The ticket has a requester-scoped record. IT Support resolves an ordinary ticket or transfers it to System Administrator. Direct Operator escalation starts in the System Administrator queue. Only System Administrator can resolve tickets after escalation. The requester sees the updated state in My Tickets. |
| Exceptions, ticket clauses | Reject invalid sessions, missing justification, unsupported categories, out-of-scope workspaces, cross-account ticket reads, attempts to route to Operator, and attempts by unauthorized roles to receive, forward or resolve escalations. A repeated direct submission using the same key and payload returns the existing ticket. A conflicting payload or stale transition is rejected. Keep the existing administrative and health exceptions. |

Replace the first three ticket Actor steps and their System counterparts with these four paired steps. Renumber subsequent non-ticket steps.

| Actor | System |
| --- | --- |
| 1. Requester selects Submit Ticket, supplies details and optionally selects a workspace. The requester opens My Tickets to view progress. | 1. Validate account, ticket fields and workspace membership. Create an ordinary ticket in the IT Support Queue and expose it to the requester in My Tickets. |
| 2. Platform Operator selects Report Incident, chooses Direct escalation, enters their technical incident details and justification, and submits. | 2. Verify active Operator and scope, create one incident owned by the caller, record the justification and route it to System Administrator. Show it in the caller's My Tickets. |
| 3. IT Support reviews an ordinary ticket and can assign it to active Support. Support resolves it or escalates the unresolved ticket with evidence. | 3. Lock the ticket and validate its state. Save the assignment or resolution, or route the escalation exclusively to System Administrator. |
| 4. System Administrator opens Escalated Tickets, reviews either escalation path and enters a resolution. | 4. Verify System Administrator role and an unresolved Admin-routed ticket, record the resolution, and make the result visible in the requester's My Tickets. |

**UCD** — Associate the Platform Operator with Monitor System and Worker Health, Submit Ordinary Ticket, Track Own Tickets and Directly Escalate Own Technical Incident. Associate IT Support with Triage Ordinary Tickets, Assign Ordinary Ticket, Resolve Ordinary Ticket, and Escalate Unresolved Ordinary Ticket. Associate only System Administrator with Receive Escalated Ticket and Resolve Escalated Ticket. Keep the separate System Administrator account, integrity and log associations. Associate the SEO or workspace requester with Submit Ordinary Ticket and Track Own Tickets.

**Activity diagram** — Use Requester, Platform Operator, IT Support, TraceLink and System Administrator swimlanes. In the Operator lane branch on Ordinary ticket or Direct technical escalation. The ordinary branch joins the ordinary Support submission flow. The direct branch requires justification and enters Admin Escalated Tickets immediately. From Support triage, the resolvable branch ends in Support resolution and the unresolved branch captures evidence and reaches the same Admin queue. Only the Admin lane resolves escalated cases. Both closure paths update requester-visible status.

**SRS FR-8.2 replacement for ticket routing** — “TraceLink shall allow active users to submit ordinary tickets to IT Support and view tickets they submitted. IT Support shall triage, assign and resolve ordinary tickets or escalate an unresolved ticket exclusively to the System Administrator with an evidence note.”

**SRS FR-8.8 replacement for escalation roles** — “TraceLink shall allow an active Platform Operator to create and directly escalate their own technical incident to the System Administrator with a required justification. The System Administrator shall be the sole recipient and resolver of escalated tickets from either path. TraceLink shall deny Platform Operators access to the general Support Queue, escalated-ticket inbox, ticket assignment, forwarding and resolution actions, other requesters' tickets, and platform account administration. A requester shall retain access to their submitted ticket throughout its lifecycle.”

## Kurt — Test 6

Use the [updated cases](POST_D10_TEST6_CHECKLIST.md) for browser and API acceptance, including simultaneous submission and resolution and a populated upgrade.

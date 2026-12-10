# ADR 084 — System Administrator ownership of ticket escalations

Date 2026-12-10. Accepted for the Operator escalation checkpoint. Supersedes the routing and authorization decision in [ADR 083](083-operator-to-admin-ticket-handoff.md).

## Decision

Active Platform Operators can submit and track an ordinary ticket or create their own technical incident directly in the System Administrator escalation queue. Direct creation requires justification and fixes the requester and escalator to the authenticated account. It creates a new ticket and accepts no existing ticket ID or routing fields. IT Support triages, assigns and resolves ordinary tickets and can escalate unresolved tickets to System Administrator. System Administrator alone can receive and resolve escalations. My Tickets remains requester-scoped across both paths.

The API adds a dedicated endpoint so existing ordinary submissions retain their semantics. It uses a requester-scoped UUID v4 idempotency key and a database uniqueness constraint. The lifecycle transaction rechecks active account, current session and role, then uses the existing ticket row lock for transitions. Retry with the same normalized payload returns the existing ticket. A conflicting payload gets 409. The persisted escalation actor, note and timestamp provide an audit record even when optional security logging is disabled.

## Upgrade

The migration treats an unresolved ticket whose current destination is Operator as pending administrative work. It preserves its status, requester, assignee, note, initiating actor and original escalation time. It updates the destination and records a system reroute timestamp and reason on the same row. Resolved Operator tickets, previously forwarded tickets, ordinary tickets and their historical fields retain their values. Keep the Operator role enum value and ADR 083 handoff columns for compatibility. A database constraint prevents an unresolved ticket from returning to the legacy Operator destination.

Deploy migration 24 and the aligned API together. The database constraint intentionally rejects legacy writers that try to create active Operator escalations. The API report includes the payload, responses and integration details.

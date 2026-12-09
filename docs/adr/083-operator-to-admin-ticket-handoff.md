# ADR 083 — Operator can hand off a technical incident to System Admin

An active Operator can submit and track a personal support ticket through the usual requester routes. For a ticket routed to the Operator role by Support, an Operator can advance the handoff to System Admin with a note. Support routing to the technical role identifies the incidents eligible for this path. The role queue is the receiving assignment because the current model assigns escalations to roles.

The transaction checks current account status and role, locks the ticket, validates receiving role and state, and updates routing and handoff metadata together. Preserve Support's initial note, actor and timestamp and add separate fields for the Operator handoff. System Admin can resolve the transferred ticket. Support writes remain blocked after escalation. The prior receiving role loses write access on handoff.

Treat this as the narrow interpretation of Kurt's proposal. The Operator route accepts only ADMIN as the destination and blocks requester self-escalation. General support queue access and platform account authority stay with their existing roles.

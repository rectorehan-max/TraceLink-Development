# TraceLink final Operator escalation alignment

## Baseline and scope

The local Test 5 archive SHA-256 is `4e2aea4c8fe4c8207333c168342be44b4dc6c1d4631555e41773b854f051af3b`. All 319 entries passed CRC checks. Its 214 Git-tracked paths matched `52fde15a11c97a863591e2e1b8dd505f34780611`, with nine CRLF-only differences. GitHub returned that commit for `20261209_Amiel_PostD10-Test5Corrections`. Default HEAD `db68817f5adc0955b3005dcd053b49903545a495` was an ancestor containing Kristoff's merge. The separate staged TraceLink checkout and Kristoff import were left in place. This isolated copy uses the approved checkpoint and includes its verification evidence.

## API contract

All paths below are under `/api`. Every response carries `X-Request-Id`. Errors handled by the support ticket result helper also include `correlationId`. Shared authentication and role errors use the existing response shape. The old Operator forwarding path falls through to the API's `404 ROUTE_NOT_FOUND`.

| Purpose | Method and path | Active role |
| --- | --- | --- |
| Create ordinary ticket | `POST /support/tickets` | Any signed-in requester |
| Create direct escalation | `POST /support/tickets/direct-escalation` | Operator |
| My Tickets | `GET /support/tickets` and `GET /support/tickets/:ticketId` | Requester only |
| Ordinary queue | `GET /support/queue` | Support |
| Assign or resolve ordinary ticket | `PATCH /support/queue/:ticketId/assignment` or `/resolution` | Support |
| Escalate ordinary ticket | `PATCH /support/queue/:ticketId/escalation` | Support |
| Escalated tickets | `GET /support/escalations` | System Administrator |
| Resolve escalation | `PATCH /support/escalations/:ticketId/resolution` | System Administrator |

### Operator direct submission

Set `Idempotency-Key` to one UUID v4 per submission intent. Reuse it after a timeout or network retry. Use a new key for a new incident. The key is scoped to the requester and omitted from ticket responses. Required fields are `subject` (1–150), `description` (1–4000), `issueType` and `note` (1–2000). Text is trimmed and rejects embedded NULs. `severity` defaults to `MEDIUM` and accepts `LOW`, `MEDIUM`, `HIGH`, or `CRITICAL`. Omit `workspaceId`, use null, or send the numeric ID of a workspace the Operator belongs to. The direct route accepts `TECHNICAL_INCIDENT`, `SCAN_PROBLEM`, and `RESULTS_REPORTS`. `TECHNICAL_INCIDENT` covers platform or worker issues that lack a more specific technical category. The server validates the declared class and justification. Admin judges the incident evidence.

```json
{
  "subject": "Scan worker heartbeat stopped",
  "description": "The worker dashboard reports no heartbeat after the scheduled restart.",
  "issueType": "TECHNICAL_INCIDENT",
  "severity": "HIGH",
  "note": "Restoring the worker requires administrator access."
}
```

The server creates one `OPEN` ticket, fixes `requesterId` and `escalatedById` to the caller, sets `escalatedToRole` to `ADMIN`, records the note and timestamp, and leaves `assigneeId` empty. Response is `201 {"ticket":{...}}`. Same-key normalized replay returns `200` with that ticket's current state, including after resolution. A same-key payload conflict returns `409 IDEMPOTENCY_CONFLICT`. A workspace that was deleted can clear the stored workspace reference, so replay of the original attachment may conflict. My Tickets still provides access to the ticket.

| Status | Error or condition |
| --- | --- |
| 400 | `INVALID_TICKET` for a missing or invalid subject or description |
| 400 | `INVALID_TICKET_CATEGORY` for an invalid technical type or severity |
| 400 | `INVALID_DIRECT_ESCALATION` for a missing or invalid note or key, or extra fields such as `requesterId`, `ticketId`, `assigneeId` or `toRole` |
| 400 | `INVALID_TICKET_WORKSPACE` for an invalid ID or workspace outside current membership |
| 401 | Missing, invalid, revoked or expired session, or inactive account |
| 403 | Existing internal role denial for a non-Operator. `OPERATOR_REQUIRED` if the role fails the transactional recheck |
| 409 | `IDEMPOTENCY_CONFLICT` for the same requester/key with different normalized inputs |

### Support and Administrator transitions

Support sends `{"toRole":"ADMIN","note":"Evidence and reason for escalation"}` to the ordinary escalation endpoint. Success is 200. Wrong destination, invalid ID or invalid note is `400 INVALID_SUPPORT_ESCALATION`. The ordinary queue contains tickets with no escalation destination. Support gets 404 when attempting to update a directly escalated incident. A stale ordinary transition on a Support-origin escalation gets 409. Admin sends `{"resolution":"Fix and outcome"}` to the escalation resolution endpoint and receives 200. A missing or out-of-scope ticket gets 404. Terminal and duplicate transitions get `409 TICKET_RESOLVED` or `409 TICKET_ESCALATED`. An assigned ordinary ticket keeps its assignment as historical context after escalation. Requesters can still read and track their tickets.

The application emits `TICKET_ESCALATED` (direct action `OPERATOR_DIRECT_ESCALATION`, Support action `ESCALATE_TICKET`) and `ESCALATION_RESOLVED` for committed changes using the request correlation ID. Idempotent replay does not emit another escalation event. Optional security log delivery depends on the existing logger configuration. The database retains the ticket and audit fields independently. Ordinary submissions retain their existing behavior, including accepting separate reports with identical text.

## Migration and history

Migration `20261210100000_operator_escalation_alignment` records `legacyReroutedAt` and `legacyRerouteReason = SYSTEM_OPERATOR_TO_ADMIN_ALIGNMENT` for unresolved Operator-routed rows. The reason identifies a system action from Operator to Admin. The original escalation actor, timestamp, note, status and assignee remain available. Previously resolved Operator records stay visible to their original requester as history. Previously completed Operator-to-Admin handoff data remains intact. Existing workspace, invitation and scan policies follow the Test 5 checkpoint.

- [ADR 084](docs/adr/084-operator-escalation-alignment.md)
- [Verification report](OPERATOR_ALIGNMENT_VERIFICATION.md)
- [Frontend checklist](POST_D10_FRONTEND_AND_PAPER_CHECKLIST.md)
- [Paper and RBAC handoff](OPERATOR_ALIGNMENT_TEAM_HANDOFF.md)
- [Test 6 cases](POST_D10_TEST6_CHECKLIST.md)

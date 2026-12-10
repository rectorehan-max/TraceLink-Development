\set ON_ERROR_STOP on
SELECT inet_server_addr() = '127.0.0.1'::inet AND inet_server_port() = 55462
    AND current_database() ~ '^tracelink_operator_upgrade_[0-9]+$' AS disposable \gset
\if :disposable
\else
  \quit 3
\endif

INSERT INTO "user" (user_id, full_name, email, password_hash, updated_at, internal_role)
VALUES (901, 'Requester', 'requester@example.test', 'fixture only', now(), 'USER'),
       (902, 'Support', 'support@example.test', 'fixture only', now(), 'SUPPORT'),
       (903, 'Operator', 'operator@example.test', 'fixture only', now(), 'OPERATOR');

INSERT INTO support_ticket
    (support_ticket_id, requester_user_id, assignee_user_id, subject, description, status,
    escalated_to_role, escalation_note, escalated_by_user_id, escalated_at, updated_at)
VALUES (911, 901, NULL, 'Legacy open', 'fixture', 'OPEN', 'OPERATOR', 'Original triage', 902, '2026-01-01', '2026-01-01'),
       (912, 903, 902, 'Legacy assigned', 'fixture', 'ASSIGNED', 'OPERATOR', 'Original triage', 902, '2026-01-01', '2026-01-01'),
       (913, 901, 902, 'Legacy resolved', 'fixture', 'RESOLVED', 'OPERATOR', 'Original triage', 902, '2026-01-01', '2026-01-01'),
       (914, 901, 902, 'Prior handoff', 'fixture', 'ASSIGNED', 'ADMIN', 'Original triage', 902, '2026-01-01', '2026-01-01'),
       (915, 903, NULL, 'Ordinary', 'fixture', 'OPEN', NULL, NULL, NULL, NULL, '2026-01-01');
UPDATE support_ticket SET resolution = 'Historical fix', resolved_at = '2026-01-02' WHERE support_ticket_id = 913;
UPDATE support_ticket SET operator_handoff_note = 'Prior handoff evidence', operator_handoff_by_user_id = 903,
    operator_handoff_at = '2026-01-02' WHERE support_ticket_id = 914;

CREATE TABLE upgrade_fixture_snapshot AS
SELECT support_ticket_id AS id, to_jsonb(ticket) AS original FROM support_ticket AS ticket;

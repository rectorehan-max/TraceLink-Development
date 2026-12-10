BEGIN;

ALTER TABLE support_ticket
    ADD COLUMN direct_request_key UUID,
    ADD COLUMN legacy_rerouted_at TIMESTAMP(3),
    ADD COLUMN legacy_reroute_reason VARCHAR(80);

UPDATE support_ticket
SET escalated_to_role = 'ADMIN',
    legacy_rerouted_at = CURRENT_TIMESTAMP AT TIME ZONE 'UTC',
    legacy_reroute_reason = 'SYSTEM_OPERATOR_TO_ADMIN_ALIGNMENT',
    updated_at = CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
WHERE escalated_to_role = 'OPERATOR' AND status <> 'RESOLVED';

CREATE UNIQUE INDEX support_ticket_requester_direct_key
    ON support_ticket (requester_user_id, direct_request_key);

ALTER TABLE support_ticket
    ADD CONSTRAINT support_ticket_no_active_operator_escalation CHECK (
        escalated_to_role IS DISTINCT FROM 'OPERATOR' OR status = 'RESOLVED'
    ),
    ADD CONSTRAINT support_ticket_legacy_reroute_check CHECK (
        (legacy_rerouted_at IS NULL AND legacy_reroute_reason IS NULL)
        OR (legacy_rerouted_at IS NOT NULL
            AND legacy_reroute_reason IS NOT DISTINCT FROM 'SYSTEM_OPERATOR_TO_ADMIN_ALIGNMENT'
            AND escalated_to_role IS NOT DISTINCT FROM 'ADMIN')
    ),
    ADD CONSTRAINT support_ticket_direct_escalation_check CHECK (
        direct_request_key IS NULL
        OR (escalated_to_role IS NOT DISTINCT FROM 'ADMIN'
            AND escalated_by_user_id IS NOT DISTINCT FROM requester_user_id
            AND escalation_note IS NOT NULL AND escalated_at IS NOT NULL)
    );

COMMIT;

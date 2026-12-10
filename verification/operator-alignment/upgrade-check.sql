\set ON_ERROR_STOP on
DO $check$
BEGIN
    IF (SELECT count(*) FROM support_ticket) <> 5 THEN
        RAISE EXCEPTION 'Ticket count changed';
    END IF;
    IF EXISTS (
        SELECT FROM support_ticket AS t JOIN upgrade_fixture_snapshot AS s ON t.support_ticket_id = s.id
        WHERE s.id IN (911, 912) AND (
            t.escalated_to_role IS DISTINCT FROM 'ADMIN'
            OR t.legacy_rerouted_at IS NULL OR t.legacy_rerouted_at <> t.updated_at
            OR t.legacy_reroute_reason IS DISTINCT FROM 'SYSTEM_OPERATOR_TO_ADMIN_ALIGNMENT'
            OR t.direct_request_key IS NOT NULL
            OR (to_jsonb(t) - ARRAY['escalated_to_role', 'updated_at', 'legacy_rerouted_at',
                'legacy_reroute_reason', 'direct_request_key'])
                IS DISTINCT FROM (s.original - ARRAY['escalated_to_role', 'updated_at'])
        )
    ) THEN
        RAISE EXCEPTION 'Unresolved legacy tickets were not transferred with their original data';
    END IF;
    IF EXISTS (
        SELECT FROM support_ticket AS t JOIN upgrade_fixture_snapshot AS s ON t.support_ticket_id = s.id
        WHERE s.id IN (913, 914, 915) AND (
            t.legacy_rerouted_at IS NOT NULL OR t.legacy_reroute_reason IS NOT NULL OR t.direct_request_key IS NOT NULL
            OR (to_jsonb(t) - ARRAY['legacy_rerouted_at', 'legacy_reroute_reason', 'direct_request_key'])
                IS DISTINCT FROM s.original
        )
    ) THEN
        RAISE EXCEPTION 'Historical, existing Admin, or ordinary ticket changed';
    END IF;
    BEGIN
        UPDATE support_ticket SET escalated_to_role = 'OPERATOR' WHERE support_ticket_id = 915;
        RAISE EXCEPTION 'Legacy route was accepted';
    EXCEPTION WHEN check_violation THEN
        IF SQLERRM NOT LIKE '%support_ticket_no_active_operator_escalation%' THEN RAISE; END IF;
    END;
    RAISE NOTICE 'PASS: 2 reroutes with system audit, 3 unchanged rows, and legacy route constraint';
END
$check$;
SELECT support_ticket_id, status, escalated_to_role, legacy_reroute_reason FROM support_ticket ORDER BY 1;

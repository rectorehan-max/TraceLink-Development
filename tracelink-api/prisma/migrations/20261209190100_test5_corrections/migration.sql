BEGIN;

UPDATE review_assignment AS assignment
SET status = 'CANCELLED', cancellation_reason = 'ASSIGNEE_BECAME_OWNER',
    resolved_at = CURRENT_TIMESTAMP
FROM scan_result AS result
JOIN scan_job AS job ON job.scan_job_id = result.scan_job_id
JOIN url_batch AS batch ON batch.url_batch_id = job.url_batch_id
JOIN workspace_member AS member ON member.workspace_id = batch.workspace_id
WHERE assignment.scan_result_id = result.scan_result_id
    AND assignment.assignee_user_id = member.user_id AND member.role = 'OWNER'
    AND assignment.status = 'OPEN';

ALTER TABLE workspace_invite ADD COLUMN invitee_email VARCHAR(255);
UPDATE workspace_invite AS invite
SET invitee_email = account.email
FROM "user" AS account WHERE account.user_id = invite.invitee_user_id;
ALTER TABLE workspace_invite ALTER COLUMN invitee_email SET NOT NULL;

ALTER TABLE support_ticket
    ADD COLUMN operator_handoff_note VARCHAR(2000),
    ADD COLUMN operator_handoff_by_user_id INTEGER,
    ADD COLUMN operator_handoff_at TIMESTAMP(3),
    ADD CONSTRAINT support_ticket_operator_handoff_by_user_id_fkey
        FOREIGN KEY (operator_handoff_by_user_id) REFERENCES "user"(user_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT support_ticket_operator_handoff_state_check CHECK (
        (operator_handoff_note IS NULL AND operator_handoff_by_user_id IS NULL AND operator_handoff_at IS NULL)
        OR (operator_handoff_note IS NOT NULL AND operator_handoff_by_user_id IS NOT NULL
            AND operator_handoff_at IS NOT NULL AND escalated_to_role IS NOT DISTINCT FROM 'ADMIN')
    );

COMMIT;

BEGIN;

CREATE TYPE "ReviewAssignmentStatus" AS ENUM ('OPEN', 'COMPLETED', 'CANCELLED');
CREATE TYPE "ReviewAssignmentCancellation" AS ENUM
    ('CANCELLED_BY_MANAGER', 'REASSIGNED', 'MEMBER_REMOVED', 'ASSIGNEE_INELIGIBLE', 'LEGACY_INELIGIBLE');

ALTER TABLE review_assignment
    ADD COLUMN status "ReviewAssignmentStatus" NOT NULL DEFAULT 'OPEN',
    ADD COLUMN resolved_at TIMESTAMP(3),
    ADD COLUMN cancellation_reason "ReviewAssignmentCancellation",
    ADD COLUMN resolved_by_user_id INTEGER REFERENCES "user"(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD COLUMN completed_review_id INTEGER;

-- Old rows record routing only. Previous review timestamps cannot prove completion.
UPDATE review_assignment AS assignment
SET status = 'CANCELLED', cancellation_reason = 'LEGACY_INELIGIBLE', resolved_at = CURRENT_TIMESTAMP
WHERE NOT EXISTS (
    SELECT 1 FROM scan_result AS result
    JOIN scan_job AS job ON job.scan_job_id = result.scan_job_id
    JOIN url_batch AS batch ON batch.url_batch_id = job.url_batch_id
    JOIN workspace_member AS member ON member.workspace_id = batch.workspace_id
        AND member.user_id = assignment.assignee_user_id
    JOIN "user" AS assignee ON assignee.user_id = member.user_id
    WHERE result.scan_result_id = assignment.scan_result_id
        AND assignee.account_status = 'ACTIVE' AND assignee.internal_role = 'USER'
);

DROP INDEX review_assignment_scan_result_id_key;
CREATE UNIQUE INDEX review_assignment_open_result_key ON review_assignment (scan_result_id) WHERE status = 'OPEN';
CREATE INDEX review_assignment_scan_result_id_review_assignment_id_idx ON review_assignment (scan_result_id, review_assignment_id);
CREATE UNIQUE INDEX manual_review_completion_identity_key
    ON manual_review (manual_review_id, scan_result_id, reviewer_user_id);
CREATE UNIQUE INDEX review_assignment_review_identity_key
    ON review_assignment (completed_review_id, scan_result_id, assignee_user_id);

ALTER TABLE review_assignment
    ADD CONSTRAINT review_assignment_completion_identity_fkey
        FOREIGN KEY (completed_review_id, scan_result_id, assignee_user_id)
        REFERENCES manual_review (manual_review_id, scan_result_id, reviewer_user_id) ON UPDATE CASCADE,
    ADD CONSTRAINT review_assignment_resolution_check CHECK (
        (status = 'OPEN' AND resolved_at IS NULL AND cancellation_reason IS NULL
            AND resolved_by_user_id IS NULL AND completed_review_id IS NULL)
        OR (status = 'COMPLETED' AND resolved_at IS NOT NULL AND cancellation_reason IS NULL
            AND resolved_by_user_id IS NOT NULL AND resolved_by_user_id = assignee_user_id AND completed_review_id IS NOT NULL)
        OR (status = 'CANCELLED' AND resolved_at IS NOT NULL AND cancellation_reason IS NOT NULL AND completed_review_id IS NULL)
    );

COMMIT;

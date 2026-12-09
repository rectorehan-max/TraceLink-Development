\set ON_ERROR_STOP on
SELECT current_database() ~ '^tracelink_postd10_upgrade_[0-9]+$' AS disposable \gset
\if :disposable
\else
  \quit 3
\endif

INSERT INTO "user" (user_id, full_name, email, password_hash, updated_at)
VALUES (8101, 'Legacy owner', 'owner@example.test', 'unused test fixture', now()),
       (8102, 'Legacy member', 'member@example.test', 'unused test fixture', now());
INSERT INTO workspace (workspace_id, name, created_by_user_id)
VALUES (8101, 'Legacy workspace', 8101);
INSERT INTO workspace_member (workspace_id, user_id, role)
VALUES (8101, 8101, 'OWNER'), (8101, 8102, 'MEMBER');
INSERT INTO url_batch (url_batch_id, uploaded_by_user_id, batch_name, source_filename, source_file_type, updated_at, workspace_id)
VALUES (8101, 8101, 'Legacy batch', 'test.csv', 'csv', now(), 8101);
INSERT INTO scan_job (scan_job_id, url_batch_id, initiated_by_user_id, total_urls, updated_at)
VALUES (8101, 8101, 8101, 3, now());
INSERT INTO url (url_id, url_batch_id, source_row_number, original_url, input_status)
VALUES (8101, 8101, 1, 'https://fixture.example.test/a', 'VALID'),
       (8102, 8101, 2, 'https://fixture.example.test/b', 'VALID'),
       (8103, 8101, 3, 'https://fixture.example.test/c', 'VALID');
INSERT INTO scan_result (scan_result_id, scan_job_id, url_id, checked_at)
VALUES (8101, 8101, 8101, now()), (8102, 8101, 8102, now()), (8103, 8101, 8103, now());
INSERT INTO review_assignment (review_assignment_id, scan_result_id, assignee_user_id, assigned_by_user_id)
VALUES (8101, 8101, 8101, 8102), (8102, 8102, 8102, 8101);
INSERT INTO review_assignment (review_assignment_id, scan_result_id, assignee_user_id, assigned_by_user_id,
    status, resolved_at, cancellation_reason)
VALUES (8103, 8103, 8101, 8102, 'CANCELLED', now(), 'CANCELLED_BY_MANAGER');
INSERT INTO workspace_invite (workspace_invite_id, workspace_id, invitee_user_id, token_hash, expires_at)
VALUES (8101, 8101, 8102, repeat('a', 64), now() + interval '1 hour');

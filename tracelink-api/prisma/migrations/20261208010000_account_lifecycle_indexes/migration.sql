BEGIN;
CREATE INDEX "user_internal_role_account_status_idx" ON "user" ("internal_role", "account_status");
CREATE INDEX "scan_job_initiated_by_user_id_scan_status_idx" ON "scan_job" ("initiated_by_user_id", "scan_status");
CREATE INDEX "workspace_invite_invitee_user_id_idx" ON "workspace_invite" ("invitee_user_id");
COMMIT;

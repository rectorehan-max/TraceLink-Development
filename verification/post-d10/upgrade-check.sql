\set ON_ERROR_STOP on
DO $$
BEGIN
  IF (SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) <> 23 THEN
    RAISE EXCEPTION 'Unexpected migration ledger count';
  END IF;
  IF NOT EXISTS (SELECT FROM review_assignment WHERE review_assignment_id = 8101
      AND status = 'CANCELLED' AND cancellation_reason = 'ASSIGNEE_BECAME_OWNER' AND resolved_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Open Owner assignment was not cancelled';
  END IF;
  IF NOT EXISTS (SELECT FROM review_assignment WHERE review_assignment_id = 8102 AND status = 'OPEN')
      OR NOT EXISTS (SELECT FROM review_assignment WHERE review_assignment_id = 8103
          AND status = 'CANCELLED' AND cancellation_reason = 'CANCELLED_BY_MANAGER') THEN
    RAISE EXCEPTION 'Member work or terminal history was changed';
  END IF;
  IF (SELECT count(*) FROM workspace_member WHERE workspace_id = 8101) <> 2 THEN
    RAISE EXCEPTION 'Existing memberships were changed';
  END IF;
  IF NOT EXISTS (SELECT FROM workspace_invite WHERE workspace_invite_id = 8101
      AND invitee_email = 'member@example.test' AND token_hash = repeat('a', 64)
      AND expires_at > now() AND accepted_at IS NULL AND revoked_at IS NULL) THEN
    RAISE EXCEPTION 'Pending invitation was not preserved with its email';
  END IF;
END $$;
SELECT 'PASS upgrade from D10 with legacy Owner/member assignments, history, memberships and pending invitation';

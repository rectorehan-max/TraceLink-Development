DO $$
BEGIN
  IF (SELECT count(*) FROM workspace WHERE workspace_id IN (7101, 7102)
      AND member_can_submit_scans AND member_can_refresh_scans AND member_can_review AND member_can_export) <> 2 THEN
    RAISE EXCEPTION 'Legacy workspaces did not preserve enabled permissions';
  END IF;
  IF (SELECT count(*) FROM workspace_member WHERE workspace_id IN (7101, 7102) AND role = 'OWNER') <> 2 THEN
    RAISE EXCEPTION 'Legacy owner membership changed';
  END IF;
  IF NOT EXISTS (SELECT FROM workspace WHERE workspace_id = 7102 AND workspace_status = 'ARCHIVED'
      AND archived_at = TIMESTAMP '2026-12-08 12:00:00') THEN
    RAISE EXCEPTION 'Legacy archive state changed';
  END IF;
END $$;
SELECT workspace_id, workspace_status, member_can_submit_scans, member_can_refresh_scans,
       member_can_review, member_can_export FROM workspace WHERE workspace_id IN (7101,7102)
ORDER BY workspace_id;

INSERT INTO "user" (user_id, full_name, email, password_hash, updated_at)
VALUES (7101, 'Legacy fixture', 'd07-legacy@example.test', 'unused synthetic fixture', CURRENT_TIMESTAMP);
INSERT INTO workspace (workspace_id, name, created_by_user_id, workspace_status, archived_at)
VALUES (7101, 'D06 active fixture', 7101, 'ACTIVE', NULL),
       (7102, 'D06 archived fixture', 7101, 'ARCHIVED', TIMESTAMP '2026-12-08 12:00:00');
INSERT INTO workspace_member (workspace_id, user_id, role)
VALUES (7101, 7101, 'OWNER'), (7102, 7101, 'OWNER');

BEGIN;
INSERT INTO "user" (full_name, email, password_hash, updated_at)
SELECT 'D-03 plan fixture', 'd03-plan-' || n || '@example.test', 'unusable', now()
FROM generate_series(1, 20000) AS n;
INSERT INTO workspace (name, created_by_user_id)
SELECT 'D-03 query plan', user_id FROM "user" WHERE email = 'd03-plan-1@example.test';
INSERT INTO workspace_member (workspace_id, user_id, role)
SELECT w.workspace_id, u.user_id, 'MEMBER'
FROM workspace w CROSS JOIN "user" u
WHERE w.name = 'D-03 query plan' AND u.email LIKE 'd03-plan-%@example.test';
ANALYZE workspace_member;
SELECT workspace_id AS ws FROM workspace WHERE name = 'D-03 query plan' \gset
SELECT user_id AS actor FROM "user" WHERE email = 'd03-plan-10000@example.test' \gset
SELECT count(*) AS membership_rows FROM workspace_member;
EXPLAIN (ANALYZE, BUFFERS)
SELECT m.role, w.workspace_status
FROM workspace_member m JOIN workspace w USING (workspace_id)
WHERE m.workspace_id = :ws AND m.user_id = :actor;
ROLLBACK;

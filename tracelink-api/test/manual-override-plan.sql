-- Run after manual-override.test.js against its disposable database.
-- Production table layout and indexes, synthetic rows rolled back after measurement.
\set ON_ERROR_STOP on
SELECT current_database() ~ '^tracelink_d05_test(_[a-z0-9]+)?$' AS disposable \gset
\if :disposable
\else
  \echo Use a disposable D-05 test database.
  \quit
\endif

BEGIN;
SELECT max(scan_job_id) AS job_id FROM scan_job WHERE retry_of_job_id IS NULL \gset
SELECT initiated_by_user_id AS actor_id, url_batch_id AS batch_id
FROM scan_job WHERE scan_job_id = :job_id \gset

WITH fresh_urls AS (
  INSERT INTO url (url_batch_id, source_row_number, original_url, input_status, is_processable)
  SELECT :batch_id, 100 + n, 'https://benchmark.example.test/' || n, 'VALID', true
  FROM generate_series(1, 1000) AS n
  RETURNING url_id
), fresh_results AS (
  INSERT INTO scan_result (scan_job_id, url_id, technical_status, checked_at)
  SELECT :job_id, url_id, 'OPERATIONAL', now() FROM fresh_urls
  RETURNING scan_result_id
)
INSERT INTO manual_review (scan_result_id, reviewer_user_id, decision, reason, override_status)
SELECT scan_result_id, :actor_id, 'OVERRIDDEN', 'Synthetic plan fixture', 'BROKEN'
FROM fresh_results CROSS JOIN generate_series(1, 20)
WHERE scan_result_id % 4 = 0;

ANALYZE scan_result;
ANALYZE manual_review;

PREPARE lateral_review(int) AS
SELECT result.scan_result_id, review.manual_review_id, review.reviewer_user_id,
       review.decision::text, review.override_status, review.created_at
FROM scan_result AS result
CROSS JOIN LATERAL (
  SELECT manual_review_id, reviewer_user_id, decision, override_status, created_at
  FROM manual_review WHERE scan_result_id = result.scan_result_id
  ORDER BY manual_review_id DESC LIMIT 1
) AS review
WHERE result.scan_job_id = $1 AND result.checked_at IS NOT NULL;

PREPARE distinct_review(int) AS
SELECT DISTINCT ON (result.scan_result_id)
       result.scan_result_id, review.manual_review_id, review.reviewer_user_id,
       review.decision::text, review.override_status, review.created_at
FROM scan_result AS result
JOIN manual_review AS review USING (scan_result_id)
WHERE result.scan_job_id = $1 AND result.checked_at IS NOT NULL
ORDER BY result.scan_result_id, review.manual_review_id DESC;

EXPLAIN (ANALYZE, BUFFERS) EXECUTE lateral_review(:job_id);
EXPLAIN (ANALYZE, BUFFERS) EXECUTE distinct_review(:job_id);
EXPLAIN (ANALYZE, BUFFERS) EXECUTE distinct_review(:job_id);
EXPLAIN (ANALYZE, BUFFERS) EXECUTE lateral_review(:job_id);
EXPLAIN (ANALYZE, BUFFERS) EXECUTE lateral_review(:job_id);
EXPLAIN (ANALYZE, BUFFERS) EXECUTE distinct_review(:job_id);
ROLLBACK;

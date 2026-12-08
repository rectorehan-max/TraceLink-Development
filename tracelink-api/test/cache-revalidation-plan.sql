-- Run against the disposable D-04 database after the fixture suite.
SELECT scope_key, url_fingerprint
FROM cache_record
WHERE cache_status = 'FRESH' AND expires_at > now()
ORDER BY cache_record_id DESC
LIMIT 1
\gset

EXPLAIN (ANALYZE, BUFFERS)
SELECT c.scan_result_id
FROM cache_record c
JOIN scan_result r USING (scan_result_id)
WHERE c.scope_key = :'scope_key'
  AND c.url_fingerprint IN (:'url_fingerprint', repeat('0', 64))
  AND c.cache_status = 'FRESH'
  AND c.expires_at > now()
  AND r.technical_status = 'OPERATIONAL';

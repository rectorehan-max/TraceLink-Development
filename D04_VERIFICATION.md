# D-04 verification record

December 8, 2026. Windows, Node 24.20.0, Prisma 5.22.0 and disposable PostgreSQL 16.16 on loopback. All 19 migrations applied to each of three fresh databases. Prisma Client generated successfully. The disposable server was stopped after verification.

| Test suite | Passed | Failed |
| --- | ---: | ---: |
| D-04 Cache Revalidation | 6 | 0 |
| D-03 Scan Authorization | 8 | 0 |
| D-02 Account Lifecycle | 1 | 0 |
| D-01 Transactional Email (simulated Resend) | 1 | 0 |

The D-04 test count includes the parent suite and five subtests. D-03 used its existing assertions with a worker-heartbeat stand-in added to its queue test double. The D-02 harness emitted a warning because its older queue mock lacks the heartbeat export, which the suite does not call. An intermediate rerun that reused the D-02 database had leftover administrator fixtures and failed the last-admin assertion. The final fresh-database run passed that assertion and the full suite.

## Controlled performance runs

Each repeat began with a distinct set of 20 URLs in one personal scope and the same accessible HTML fixture, target keyword and evaluator identity. The cold scan started with no records. An immediate rescan measured the warm path. The test then expired the same four positions (zero-based 3, 7, 11 and 15) and submitted a refresh from the completed cold job. Timings span API admission, sequential execution of any queued tasks through the real worker task function, and PostgreSQL persistence. A queue double and in-memory HTTP responses remove Redis delivery and external site latency. These timings describe the local setup.

| Workload | Full outcome cache reuse | HTTP calls | Extractions | Mock evaluations |
| --- | ---: | ---: | ---: | ---: |
| Cold processing | 0/20 | 20 | 20 | 20 |
| Warm rescan | 20/20 | 0 | 0 | 0 |
| Selective refresh | 16/20 candidates skipped as fresh | 4 | 4 | 4 |

Selective refresh avoided 16 calls per stage (80%) relative to processing all 20 cold. The targeted cache test also observed one mock evaluation and zero HTTP/extraction calls when only the keyword or criteria identity changed. The suite separately verified that expiry was preserved on cache hits. The fixture numbers measure stage invocations. Live model tokens, monetary costs and internet latency were outside the run.

| Repeat | Cold (ms) | Warm (ms) | Selective (ms) |
| --- | ---: | ---: | ---: |
| 1 | 637.7 | 296.5 | 160.5 |
| 2 | 802.4 | 360.3 | 240.5 |
| 3 | 767.6 | 382.7 | 209.6 |
| 4 | 911.1 | 512.1 | 178.6 |
| Median | 785.0 | 371.5 | 194.1 |

## PostgreSQL lookup plan

The included SQL represents the cache predicate joined to the referenced operational result, with one fixture key and one absent key. This plan used the existing composite index on its scope prefix and filtered the two fingerprints and freshness conditions. PostgreSQL also chose a sequential scan on the small result table. The execution time is a single fixture observation.

```text
Nested Loop  (cost=0.15..21.44 rows=1 width=4) (actual time=0.229..0.236 rows=1 loops=1)
   Join Filter: (c.scan_result_id = r.scan_result_id)
   Rows Removed by Join Filter: 168
   Buffers: shared hit=50 read=8 dirtied=1
   ->  Index Scan using cache_record_scope_key_url_fingerprint_key on cache_record c  (cost=0.15..8.18 rows=1 width=4) (actual time=0.108..0.114 rows=1 loops=1)
         Index Cond: ((scope_key)::text = 'u:1'::text)
         Filter: (((url_fingerprint)::text = ANY ('{e04fe925f6b0dd2c82d3e03ce5558fd4ebb061382f37d43ff3ebcc06c3a98644,0000000000000000000000000000000000000000000000000000000000000000}'::text[])) AND (cache_status = 'FRESH'::"CacheStatus") AND (expires_at > now()))
         Rows Removed by Filter: 85
         Buffers: shared hit=50 read=4 dirtied=1
   ->  Seq Scan on scan_result r  (cost=0.00..13.25 rows=1 width=4) (actual time=0.049..0.107 rows=169 loops=1)
         Filter: ((technical_status)::text = 'OPERATIONAL'::text)
         Rows Removed by Filter: 3
         Buffers: shared read=4
 Planning:
   Buffers: shared hit=129 read=33
 Planning Time: 11.863 ms
 Execution Time: 0.282 ms
```

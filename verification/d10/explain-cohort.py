"""Explain the actual checked aggregation with IDs from the synthetic large cohort."""
import os
from pathlib import Path
import re
import subprocess
from urllib.parse import urlparse

logs = Path(__file__).resolve().parent
api = logs.parents[1] / "tracelink-api"
db = urlparse(os.environ["DATABASE_URL"])
assert db.hostname == "127.0.0.1" and re.fullmatch(r"/tracelink_d10_test_[0-9]+", db.path)
psql = "C:/Program Files/PostgreSQL/16/bin/psql.exe"
options = [psql, "-X", "-w", "-d", db.path[1:], "-v", "ON_ERROR_STOP=1"]
select_ids = """
SELECT scan_job_id FROM scan_job
JOIN "user" ON user_id = initiated_by_user_id
WHERE email = 'large@example.test' AND scan_status = 'COMPLETED'
ORDER BY scan_job.created_at DESC, scan_job_id DESC LIMIT 15
"""
ids = subprocess.check_output(options + ["-Atc", select_ids], text=True).split()
assert len(ids) == 15 and all(re.fullmatch(r"[0-9]+", value) for value in ids)
query = (api / "src/lib/cohortAnalytics.js").read_text().split("return tx.$queryRaw`", 1)[1].split("`;", 1)[0]
query = query.replace('${Prisma.join(ids)}', ", ".join(ids))
plan = subprocess.check_output(options + ["-Atc", "EXPLAIN (ANALYZE, BUFFERS) " + query], text=True)
(logs / "cohort-plan.log").write_text(plan, encoding="utf-8")

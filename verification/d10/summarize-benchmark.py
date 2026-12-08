import csv
import json
from pathlib import Path
from statistics import median

here = Path(__file__).resolve().parent
output = (here / "cohort-analytics.log").read_text(encoding="utf-8-sig")
rows = [json.loads(line.split("BENCH ", 1)[1]) for line in output.splitlines() if line.startswith("BENCH ")]
assert len(rows) == 60 and all(row["databaseMsTotal"] is not None for row in rows)
with (here / "benchmark-raw.csv").open("w", newline="", encoding="utf-8") as stream:
    writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
    writer.writeheader()
    writer.writerows(rows)

def span(values):
    return f"{median(values):.2f} [{min(values):.2f}, {max(values):.2f}]"

lines = [
    "| Rows/job | Loads at once | Path | Elapsed samples | Requests/load | JSON bytes/load | Elapsed ms/load | DB duration ms/group | DB log entries/group |",
    "| ---: | ---: | --- | ---: | ---: | ---: | --- | --- | --- |",
]
for size in [25, 250]:
    for concurrency in [1, 3]:
        for mode in ["full", "per-job", "cohort"]:
            samples = [r for r in rows if (r["size"], r["concurrency"], r["mode"]) == (size, concurrency, mode)]
            assert len(samples) == 5
            first = samples[0]
            elapsed = [ms for r in samples for ms in r["elapsedMs"]]
            db = [r["databaseMsTotal"] for r in samples]
            entries = [r["databaseLogEntries"] for r in samples]
            lines.append(f'| {size} | {concurrency} | {mode} | {len(elapsed)} | {first["requestsPerLoad"]} | {first["bytesPerLoad"]} | {span(elapsed)} | {span(db)} | {span(entries)} |')
print("\n".join(lines))

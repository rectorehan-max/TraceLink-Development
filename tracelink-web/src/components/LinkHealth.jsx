import { useEffect, useState } from "react";

import { getJobResults, listJobs } from "../services/api";
import { statusMeta } from "../lib/status";

// The Overview's lead: how healthy your links are, and your recent scans laid
// out as a route, oldest to newest. Each node is one scan, coloured by what it
// found and sized by how many URLs it checked. Click a node to open the scan.

const RECENT = 8;
const dateFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

function outcomeOf(job, summary) {
  if (job.status === "FAILED") return { tone: "error", label: "Scan failed" };
  if (job.status !== "COMPLETED") return { tone: "pending", label: "Still checking" };
  const byStatus = summary?.byStatus ?? {};
  const attention = Object.entries(byStatus)
    .filter(([status]) => ["error", "warn"].includes(statusMeta(status).tone))
    .reduce((sum, [, count]) => sum + count, 0);
  return attention
    ? { tone: "warn", label: `${attention} need${attention === 1 ? "s" : ""} attention`, attention }
    : { tone: "ok", label: "All links working", attention: 0 };
}

function LinkHealth({ onOpenJob }) {
  const [data, setData] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { jobs } = await listJobs({ page: 1, pageSize: RECENT });
        const summaries = await Promise.all(
          jobs.map((job) => (job.status === "COMPLETED" ? getJobResults(job.jobId).then((d) => d.summary).catch(() => null) : null))
        );
        if (!cancelled) setData({ jobs, summaries });
      } catch {
        if (!cancelled) setData({ jobs: [], summaries: [] });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!data || data.jobs.length === 0) return null;

  // Oldest on the left, so the route reads forward in time.
  const scans = data.jobs
    .map((job, index) => ({ job, summary: data.summaries[index], outcome: outcomeOf(job, data.summaries[index]) }))
    .reverse();

  let working = 0;
  let checked = 0;
  let attention = 0;
  for (const { summary } of scans) {
    const byStatus = summary?.byStatus ?? {};
    for (const [status, count] of Object.entries(byStatus)) {
      if (["INVALID", "DUPLICATE", "PENDING"].includes(status)) continue;
      checked += count;
      if (status === "OPERATIONAL") working += count;
      if (["error", "warn"].includes(statusMeta(status).tone)) attention += count;
    }
  }
  const share = checked ? Math.round((working / checked) * 100) : null;
  // The figure's colour follows the health it reports.
  const shareTone = share == null ? "neutral" : share >= 90 ? "ok" : share >= 60 ? "warn" : "error";
  const maxUrls = Math.max(1, ...scans.map(({ job }) => job.totalUrls ?? 0));
  const latest = data.jobs[0];

  return (
    <section className="health-band" aria-labelledby="health-band-title">
      <div className="health-figure">
        <h2 id="health-band-title" className="sr-only">
          Link health
        </h2>
        <p className={`health-share tone-${shareTone}`}>
          {share ?? "—"}
          {share != null && <span>%</span>}
        </p>
        <p className="health-caption">
          of checked links work across your last {scans.length} scan{scans.length === 1 ? "" : "s"}.
        </p>
        <dl className="health-facts">
          <div>
            <dt>Links checked</dt>
            <dd>{checked.toLocaleString()}</dd>
          </div>
          <div>
            <dt>Need attention</dt>
            <dd className={attention ? "text-warn" : "text-ok"}>{attention.toLocaleString()}</dd>
          </div>
          <div>
            <dt>Last scan</dt>
            <dd>{dateFormat.format(new Date(latest.createdAt))}</dd>
          </div>
        </dl>
      </div>

      <div className="health-route" role="list" aria-label="Recent scans, oldest to newest">
        <span className="health-route-line" aria-hidden="true" />
        {scans.map(({ job, outcome }) => {
          const size = 12 + Math.round(Math.sqrt((job.totalUrls ?? 0) / maxUrls) * 14);
          return (
            <div key={job.jobId} className="health-stop" role="listitem">
              <button
                type="button"
                className={`health-node tone-${outcome.tone}`}
                style={{ width: size, height: size }}
                onClick={() => onOpenJob(job.jobId)}
                aria-label={`Open ${job.fileName}, job ${job.jobId}: ${outcome.label}, ${job.totalUrls} URLs`}
                title={`${job.fileName}: ${outcome.label}`}
              />
              <span className="health-stop-name">{job.fileName}</span>
              <span className="health-stop-meta">
                {dateFormat.format(new Date(job.createdAt))}, {outcome.label.toLowerCase()}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default LinkHealth;

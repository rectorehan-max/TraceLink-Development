import { useEffect, useState } from "react";

import { CircleAlert, LoaderCircle, RefreshCw } from "lucide-react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import StatusBadge from "../components/StatusBadge";
import { FINDING_LABELS, statusMeta } from "../lib/status";
import { getCohortAnalytics, getHealth, listAdminJobs, listAdminUsers, listEscalations, listJobs, listSupportQueue } from "../services/api";

// Analytics per actor. SEO users get D-06 cohort analytics from the API; the
// other views are computed from data the API already returns, and each section
// says what it covers.

const WEEKS = 8;
const SAMPLE_SCANS = 15; // recent finished scans whose results feed the outcome mix

const weekLabel = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

function startOfWeek(date) {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7)); // Monday
  return day;
}

// Counts per week for the last WEEKS weeks, oldest first.
function weekly(dates) {
  const thisWeek = startOfWeek(new Date());
  const buckets = Array.from({ length: WEEKS }, (_, index) => {
    const start = new Date(thisWeek);
    start.setDate(start.getDate() - (WEEKS - 1 - index) * 7);
    return { start, count: 0 };
  });
  for (const value of dates) {
    const key = startOfWeek(value).getTime();
    const bucket = buckets.find((entry) => entry.start.getTime() === key);
    if (bucket) bucket.count += 1;
  }
  return buckets;
}

function formatDuration(ms) {
  if (ms == null || Number.isNaN(ms)) return "—";
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = minutes / 60;
  return hours < 48 ? `${hours.toFixed(1)} h` : `${Math.round(hours / 24)} days`;
}

const average = (values) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null);
function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
const percent = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : "—");
const durationOf = (job) => (job.startedAt && job.completedAt ? new Date(job.completedAt) - new Date(job.startedAt) : null);

// ---- Data loaders, one per actor -------------------------------------------

// D-06: two requests. The job list, then one cohort call for the most recent
// finished scans (at most 15), instead of loading every scan's rows.
async function loadScans() {
  const { jobs, total } = await listJobs({ page: 1, pageSize: 100 });
  const sample = jobs.filter((job) => job.status === "COMPLETED").slice(0, SAMPLE_SCANS);
  let cohort = { jobs: [], unavailableJobIds: [] };
  let cohortError = "";
  if (sample.length) {
    // If this second call fails, the job-list figures still show.
    try {
      cohort = await getCohortAnalytics(sample.map((job) => job.jobId));
    } catch (err) {
      cohortError = err.message;
    }
  }
  return { jobs, total, cohort, cohortError };
}

// T4-DEF-05: the admin view also sums up the other admin tabs. Each source is
// optional, so one failing doesn't hide the job figures.
async function loadPlatform() {
  const [{ jobs, nextBeforeId }, users, escalations] = await Promise.all([
    listAdminJobs({ limit: 100 }),
    listAdminUsers({ limit: 1 }).catch(() => null),
    listEscalations(null, 100).catch(() => null),
  ]);
  return {
    jobs,
    more: Boolean(nextBeforeId),
    accounts: users?.counts ?? null,
    openEscalations: escalations ? escalations.tickets.filter((ticket) => ticket.status !== "RESOLVED").length : null,
  };
}

async function loadTickets() {
  const first = await listSupportQueue(null, 100);
  const second = first.nextBeforeId ? await listSupportQueue(first.nextBeforeId, 100) : { tickets: [], nextBeforeId: null };
  return { tickets: [...first.tickets, ...second.tickets], more: Boolean(second.nextBeforeId) };
}

const LOADERS = { USER: loadScans, ADMIN: loadPlatform, SUPPORT: loadTickets, OPERATOR: getHealth };

// ---- Building blocks -------------------------------------------------------

function Stats({ items }) {
  return (
    <dl className="stats analytics-stats">
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd className={item.tone ? `text-${item.tone}` : undefined}>{item.value}</dd>
          {item.note && <span className="analytics-note">{item.note}</span>}
        </div>
      ))}
    </dl>
  );
}

function WeeklyBars({ title, buckets, unit }) {
  const max = Math.max(1, ...buckets.map((bucket) => bucket.count));
  const total = buckets.reduce((sum, bucket) => sum + bucket.count, 0);
  return (
    <section className="panel analytics-panel" aria-labelledby={`${title}-h`}>
      <div className="panel-head">
        <div>
          <h2 id={`${title}-h`}>{title}</h2>
          <p>
            {total} {unit} in the last {WEEKS} weeks, by week starting Monday.
          </p>
        </div>
      </div>
      <div className="week-bars" role="img" aria-label={buckets.map((b) => `${weekLabel.format(b.start)}: ${b.count}`).join(", ")}>
        {buckets.map((bucket) => (
          <div key={bucket.start.getTime()} className="week-bar">
            <span className="week-value">{bucket.count || ""}</span>
            <span className="week-fill" style={{ height: `${(bucket.count / max) * 100}%` }} />
            <span className="week-label">{weekLabel.format(bucket.start)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function Breakdown({ title, description, rows, empty }) {
  const max = Math.max(1, ...rows.map((row) => row.count));
  return (
    <section className="panel analytics-panel" aria-labelledby={`${title}-h`}>
      <div className="panel-head">
        <div>
          <h2 id={`${title}-h`}>{title}</h2>
          {description && <p>{description}</p>}
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="panel-body muted">{empty}</p>
      ) : (
        <ul className="breakdown">
          {rows.map((row) => (
            <li key={row.key}>
              <span className="breakdown-label">{row.label}</span>
              <span className="breakdown-track" aria-hidden="true">
                <span className={`breakdown-fill tone-${row.tone ?? "teal"}`} style={{ width: `${(row.count / max) * 100}%` }} />
              </span>
              <strong className="breakdown-count">{row.count}</strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---- Views -----------------------------------------------------------------

function ScanAnalytics({ data }) {
  const { jobs, total, cohort, cohortError } = data;
  const summaries = cohort.jobs;
  const partialCount = summaries.filter((job) => job.partial).length;
  const unavailableCount = cohort.unavailableJobIds.length;
  if (jobs.length === 0) {
    return (
      <EmptyState icon={CircleAlert} title="No scans yet">
        Run a scan from New scan and its numbers appear here.
      </EmptyState>
    );
  }

  const finished = jobs.filter((job) => job.status === "COMPLETED");
  const failed = jobs.filter((job) => job.status === "FAILED");
  const urlsChecked = jobs.reduce((sum, job) => sum + (job.completedUrls ?? 0), 0);
  const avgDuration = average(finished.map(durationOf).filter((value) => value != null));

  const byStatus = {};
  const findings = {};
  // Effective statuses (after manual review) over checked rows only.
  for (const summary of summaries) {
    for (const [status, count] of Object.entries(summary.effectiveStatuses ?? {})) byStatus[status] = (byStatus[status] ?? 0) + count;
    for (const [finding, count] of Object.entries(summary.findings ?? {})) findings[finding] = (findings[finding] ?? 0) + count;
  }
  const checked = summaries.reduce((sum, summary) => sum + (summary.coverage?.checkedRows ?? 0), 0);
  const working = byStatus.OPERATIONAL ?? 0;
  const problems = Object.entries(byStatus)
    .filter(([status]) => ["error", "warn"].includes(statusMeta(status).tone))
    .sort((a, b) => b[1] - a[1]);

  return (
    <>
      {cohortError && (
        <p className="banner banner-warn" role="status">
          Link outcomes and page findings couldn't be loaded ({cohortError}). The scan counts below are still current.
        </p>
      )}
      <Stats
        items={[
          { label: "Scans", value: jobs.length, note: total > jobs.length ? `latest ${jobs.length} of ${total}` : undefined },
          { label: "URLs checked", value: urlsChecked.toLocaleString() },
          { label: "Links working", value: percent(working, checked), tone: "ok", note: `in the last ${summaries.length} finished scans` },
          { label: "Scans failed", value: failed.length, tone: failed.length ? "error" : undefined },
          { label: "Average scan time", value: formatDuration(avgDuration) },
        ]}
      />
      <div className="analytics-grid">
        <WeeklyBars title="Scans per week" buckets={weekly(jobs.map((job) => job.createdAt))} unit="scans" />
        <Breakdown
          title="What needs attention"
          description={`Problem results across your last ${summaries.length} finished scans.`}
          rows={problems.map(([status, count]) => ({
            key: status,
            label: <StatusBadge status={status} />,
            count,
            tone: statusMeta(status).tone,
          }))}
          empty="No broken or failing links in these scans."
        />
        <Breakdown
          title="Page findings"
          description={`SEO issues found on pages that loaded, across the same ${summaries.length} scans.`}
          rows={Object.entries(findings)
            .sort((a, b) => b[1] - a[1])
            .map(([finding, count]) => ({ key: finding, label: FINDING_LABELS[finding] ?? finding, count, tone: "warn" }))}
          empty="No page findings in these scans."
        />
      </div>
      <p className="analytics-source">
        From the scans you can open: your own and those shared in your workspaces. Outcome and finding counts use your{" "}
        {summaries.length} most recent finished scans ({checked.toLocaleString()} checked links) and reflect manual reviews.
        {partialCount > 0 && ` ${partialCount === 1 ? "1 scan was" : `${partialCount} scans were`} only partly checked.`}
        {unavailableCount > 0 &&
          ` ${unavailableCount === 1 ? "1 scan is" : `${unavailableCount} scans are`} no longer available to you and ${
            unavailableCount === 1 ? "was" : "were"
          } left out.`}
      </p>
    </>
  );
}

function PlatformAnalytics({ data }) {
  const { jobs, more, accounts, openEscalations } = data;
  const glance = [
    accounts && { label: "Active accounts", value: accounts.ACTIVE ?? 0, note: "Users and access" },
    accounts && {
      label: "Suspended or archived",
      value: (accounts.SUSPENDED ?? 0) + (accounts.ARCHIVED ?? 0),
      tone: accounts.SUSPENDED ? "warn" : undefined,
      note: "Users and access",
    },
    accounts && { label: "Closed by owners", value: accounts.DELETED ?? 0, note: "Users and access" },
    openEscalations != null && {
      label: "Open escalations",
      value: openEscalations,
      tone: openEscalations ? "warn" : "ok",
      note: "Escalated tickets",
    },
  ].filter(Boolean);
  const counts = { QUEUED: 0, PROCESSING: 0, COMPLETED: 0, FAILED: 0 };
  jobs.forEach((job) => {
    counts[job.status] = (counts[job.status] ?? 0) + 1;
  });
  const finished = counts.COMPLETED + counts.FAILED;
  const avgDuration = average(jobs.filter((job) => job.status === "COMPLETED").map(durationOf).filter((v) => v != null));
  return (
    <>
      {glance.length > 0 && (
        <section aria-label="Admin tabs at a glance">
          <h2 className="analytics-subhead">At a glance</h2>
          <Stats items={glance} />
        </section>
      )}
      <h2 className="analytics-subhead">Scan jobs</h2>
      <Stats
        items={[
          { label: "Jobs", value: jobs.length, note: more ? "latest 100" : "every job" },
          { label: "URLs checked", value: jobs.reduce((sum, job) => sum + (job.completedUrls ?? 0), 0).toLocaleString() },
          { label: "Failure rate", value: percent(counts.FAILED, finished), tone: counts.FAILED ? "error" : "ok" },
          { label: "Running now", value: counts.QUEUED + counts.PROCESSING },
          { label: "Average job time", value: formatDuration(avgDuration) },
        ]}
      />
      <div className="analytics-grid">
        <WeeklyBars title="Jobs per week" buckets={weekly(jobs.map((job) => job.createdAt))} unit="jobs" />
        <Breakdown
          title="Jobs by status"
          rows={[
            { key: "COMPLETED", label: "Finished", count: counts.COMPLETED, tone: "ok" },
            { key: "FAILED", label: "Failed", count: counts.FAILED, tone: "error" },
            { key: "PROCESSING", label: "Checking URLs", count: counts.PROCESSING, tone: "pending" },
            { key: "QUEUED", label: "Queued", count: counts.QUEUED, tone: "pending" },
          ]}
          empty="No jobs yet."
        />
      </div>
      <p className="analytics-source">From platform-wide job inspection (every account), newest 100 jobs.</p>
    </>
  );
}

function TicketAnalytics({ data }) {
  const { tickets, more } = data;
  const counts = { OPEN: 0, ASSIGNED: 0, RESOLVED: 0 };
  tickets.forEach((ticket) => {
    counts[ticket.status] = (counts[ticket.status] ?? 0) + 1;
  });
  const resolveTimes = tickets
    .filter((ticket) => ticket.resolvedAt)
    .map((ticket) => new Date(ticket.resolvedAt) - new Date(ticket.createdAt));
  return (
    <>
      <Stats
        items={[
          { label: "Tickets", value: tickets.length, note: more ? "latest 200" : "every ticket" },
          { label: "Open", value: counts.OPEN, tone: counts.OPEN ? "warn" : undefined },
          { label: "Assigned", value: counts.ASSIGNED },
          { label: "Resolved", value: counts.RESOLVED, tone: "ok" },
          { label: "Median time to resolve", value: formatDuration(median(resolveTimes)) },
        ]}
      />
      <div className="analytics-grid">
        <WeeklyBars title="New tickets per week" buckets={weekly(tickets.map((ticket) => ticket.createdAt))} unit="tickets" />
        <Breakdown
          title="Tickets by status"
          rows={[
            { key: "OPEN", label: "Open", count: counts.OPEN, tone: "warn" },
            { key: "ASSIGNED", label: "Assigned", count: counts.ASSIGNED, tone: "pending" },
            { key: "RESOLVED", label: "Resolved", count: counts.RESOLVED, tone: "ok" },
          ]}
          empty="No tickets yet."
        />
      </div>
      <p className="analytics-source">From the support queue: tickets from every account.</p>
    </>
  );
}

function OperatorAnalytics({ data }) {
  const db = data.database?.counts ?? {};
  const queue = data.queue?.counts ?? {};
  const finished = (db.COMPLETED ?? 0) + (db.FAILED ?? 0);
  return (
    <>
      <Stats
        items={[
          { label: "Jobs finished", value: db.COMPLETED ?? "—", tone: "ok" },
          { label: "Jobs failed", value: db.FAILED ?? "—", tone: db.FAILED ? "error" : undefined },
          { label: "Failure rate", value: percent(db.FAILED ?? 0, finished) },
          { label: "URL tasks waiting", value: queue.waiting ?? "—", tone: queue.waiting ? "warn" : undefined },
          { label: "URL tasks retrying", value: queue.delayed ?? "—" },
        ]}
      />
      <div className="analytics-grid">
        <Breakdown
          title="Scan queue now"
          description="URL check tasks in the queue at this moment."
          rows={[
            { key: "active", label: "Active", count: queue.active ?? 0, tone: "pending" },
            { key: "waiting", label: "Waiting", count: queue.waiting ?? 0, tone: "warn" },
            { key: "delayed", label: "Retrying", count: queue.delayed ?? 0, tone: "warn" },
            { key: "failed", label: "Failed", count: queue.failed ?? 0, tone: "error" },
          ]}
          empty="The queue isn't responding."
        />
        <Breakdown
          title="Jobs by status"
          description="Every scan job on the platform."
          rows={[
            { key: "COMPLETED", label: "Finished", count: db.COMPLETED ?? 0, tone: "ok" },
            { key: "FAILED", label: "Failed", count: db.FAILED ?? 0, tone: "error" },
            { key: "PROCESSING", label: "Checking URLs", count: db.PROCESSING ?? 0, tone: "pending" },
            { key: "QUEUED", label: "Queued", count: db.QUEUED ?? 0, tone: "pending" },
          ]}
          empty="The database isn't responding."
        />
      </div>
      <p className="analytics-source">
        From System health. Worker uptime and AI service trends aren't available yet.
      </p>
    </>
  );
}

const VIEWS = {
  USER: { view: ScanAnalytics, intro: "How your scans are going: volume, link health and the most common problems." },
  ADMIN: { view: PlatformAnalytics, intro: "Scan activity across the whole platform." },
  SUPPORT: { view: TicketAnalytics, intro: "Support workload: how many tickets arrive and how quickly they're resolved." },
  OPERATOR: { view: OperatorAnalytics, intro: "Job outcomes and the scan queue right now." },
};

function Analytics({ account }) {
  const role = VIEWS[account?.internalRole] ? account.internalRole : "USER";
  const { view: View, intro } = VIEWS[role];
  const [reload, setReload] = useState(0);
  const [state, setState] = useState({ key: null, data: null, error: null });
  const key = `${role}:${reload}`;

  useEffect(() => {
    let cancelled = false;
    LOADERS[role]()
      .then((data) => {
        if (!cancelled) setState({ key, data, error: null });
      })
      .catch((err) => {
        if (!cancelled) setState({ key, data: null, error: err });
      });
    return () => {
      cancelled = true;
    };
  }, [role, key]);

  const loading = state.key !== key;

  return (
    <div className="page">
      <PageHeader
        title="Analytics"
        actions={
          <button type="button" className="button button-secondary" onClick={() => setReload((count) => count + 1)}>
            <RefreshCw size={15} aria-hidden="true" />
            Refresh
          </button>
        }
      >
        {intro}
      </PageHeader>

      {state.error && !loading ? (
        <EmptyState icon={CircleAlert} tone="error" title="Analytics couldn't be loaded">
          {state.error.message}
        </EmptyState>
      ) : loading || !state.data ? (
        <EmptyState icon={LoaderCircle} tone="loading" title="Adding up the numbers" />
      ) : (
        <View data={state.data} />
      )}
    </div>
  );
}

export default Analytics;

import { useEffect, useState } from "react";

import { CircleAlert, Cpu, Database, Layers, LoaderCircle, RefreshCw, TriangleAlert } from "lucide-react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { getHealth } from "../services/api";
import { statusMeta } from "../lib/status";

const timeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: "medium" });

const JOB_LABELS = { QUEUED: "Queued", PROCESSING: "Processing", COMPLETED: "Completed", FAILED: "Failed" };
const QUEUE_LABELS = {
  waiting: "Waiting",
  active: "Active",
  delayed: "Delayed (retrying)",
  completed: "Completed",
  failed: "Failed",
  paused: "Paused",
};

function ServiceCard({ icon: Icon, title, probe, labels }) {
  const ok = probe.status === "ok";
  return (
    <section className="panel">
      <div className="panel-head">
        <div className="service-title">
          <Icon size={18} aria-hidden="true" />
          <h2>{title}</h2>
        </div>
        <span className={`pill tone-${ok ? "ok" : "error"}`}>{ok ? "Healthy" : "Unavailable"}</span>
      </div>
      {ok ? (
        <dl className="count-grid">
          {Object.entries(labels).map(([key, label]) => (
            <div key={key}>
              <dt>{label}</dt>
              <dd className={key === "failed" || key === "FAILED" ? (probe.counts[key] ? "text-error" : undefined) : undefined}>
                {probe.counts[key] ?? 0}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="panel-body muted">No response within 1.5 seconds. Check that the service is running.</p>
      )}
    </section>
  );
}

// SRS FR-8.7 (added 20261207): workers report a heartbeat every 10 seconds; a
// worker that stops disappears from this list within 30 seconds.
function WorkersCard({ probe }) {
  const workers = probe.status === "ok" ? probe.counts : [];
  const ok = workers.length > 0;
  return (
    <section className="panel">
      <div className="panel-head">
        <div className="service-title">
          <Cpu size={18} aria-hidden="true" />
          <h2>Scan workers</h2>
        </div>
        <span className={`pill tone-${ok ? "ok" : "error"}`}>{ok ? `${workers.length} running` : "None running"}</span>
      </div>
      {probe.status !== "ok" ? (
        <p className="panel-body muted">Worker status couldn't be read from the queue store.</p>
      ) : !ok ? (
        <p className="panel-body muted">No worker has reported in the last 30 seconds, so queued scans won't progress. Start one with npm run worker.</p>
      ) : (
        <ul className="worker-list">
          {workers.map((worker) => (
            <li key={worker.id}>
              <strong>{worker.id}</strong>
              <span className="muted">
                Running since {timeFormat.format(new Date(worker.startedAt))} · last seen {timeFormat.format(new Date(worker.lastSeen))} ·{" "}
                {worker.tasksDone} URL task{worker.tasksDone === 1 ? "" : "s"} done
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function FailuresCard({ probe }) {
  if (probe.status !== "ok") {
    return (
      <section className="panel">
        <div className="panel-head">
          <div className="service-title">
            <TriangleAlert size={18} aria-hidden="true" />
            <h2>URL failures, last 24 hours</h2>
          </div>
          <span className="pill tone-error">Unavailable</span>
        </div>
        <p className="panel-body muted">Failure counts couldn't be read.</p>
      </section>
    );
  }
  const { checked, byType } = probe.counts;
  const entries = Object.entries(byType).sort((a, b) => b[1] - a[1]);
  const failed = entries.reduce((total, [, count]) => total + count, 0);
  return (
    <section className="panel">
      <div className="panel-head">
        <div className="service-title">
          <TriangleAlert size={18} aria-hidden="true" />
          <h2>URL failures, last 24 hours</h2>
        </div>
        <span className={`pill tone-${failed ? "warn" : "ok"}`}>
          {failed} of {checked} checked
        </span>
      </div>
      {entries.length === 0 ? (
        <p className="panel-body muted">{checked ? "Every URL checked in the last day loaded normally." : "No URLs were checked in the last day."}</p>
      ) : (
        <dl className="count-grid">
          {entries.map(([type, count]) => (
            <div key={type}>
              <dt>{statusMeta(type).label}</dt>
              <dd>{count}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

// Internal support only: database and queue status with aggregate counts.
function Health() {
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);
  const [checkedAt, setCheckedAt] = useState(null);
  const [reload, setReload] = useState(0);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getHealth()
      .then((next) => {
        if (cancelled) return;
        setReport(next);
        setError(null);
        setCheckedAt(new Date());
      })
      .catch((err) => {
        if (!cancelled) setError(err);
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  return (
    <div className="page">
      <PageHeader
        title="System health"
        actions={
          <button
            type="button"
            className="button button-secondary"
            disabled={checking}
            onClick={() => {
              setChecking(true);
              setReload((count) => count + 1);
            }}
          >
            <RefreshCw size={15} aria-hidden="true" className={checking ? "spin" : undefined} />
            {checking ? "Checking…" : "Check again"}
          </button>
        }
      >
        Whether the database, scan queue and workers are responding, with job counts and recent URL failures across all users.
      </PageHeader>

      {error ? (
        <EmptyState icon={CircleAlert} tone="error" title="Health couldn't be checked">
          {error.status === 403 ? "This screen is for internal support, administrator and operator accounts." : error.message}
        </EmptyState>
      ) : !report ? (
        <EmptyState icon={LoaderCircle} tone="loading" title="Checking services" />
      ) : (
        <>
          <p className={`banner banner-${report.status === "ok" ? "ok" : "error"} health-banner`} role="status">
            {report.status === "ok"
              ? "All services are responding."
              : "Some services aren't responding. Scans may stall until they recover."}
            {checkedAt && <span className="banner-meta">Checked {timeFormat.format(checkedAt)}</span>}
          </p>
          <div className="health-grid">
            <ServiceCard icon={Database} title="Database: scan jobs" probe={report.database} labels={JOB_LABELS} />
            <ServiceCard icon={Layers} title="Scan queue: URL tasks" probe={report.queue} labels={QUEUE_LABELS} />
            {report.workers && <WorkersCard probe={report.workers} />}
            {report.failures && <FailuresCard probe={report.failures} />}
          </div>
        </>
      )}
    </div>
  );
}

export default Health;

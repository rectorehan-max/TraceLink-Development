import { useEffect, useState } from "react";

import { CircleAlert, Database, Layers, LoaderCircle, RefreshCw } from "lucide-react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { getHealth } from "../services/api";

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

// Internal support only: database and queue status with aggregate counts.
function Health() {
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);
  const [checkedAt, setCheckedAt] = useState(null);
  const [reload, setReload] = useState(0);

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
          <button type="button" className="button button-secondary" onClick={() => setReload((count) => count + 1)}>
            <RefreshCw size={15} aria-hidden="true" />
            Check again
          </button>
        }
      >
        Whether the database and scan queue are responding, with job counts across all users.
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
          </div>
        </>
      )}
    </div>
  );
}

export default Health;

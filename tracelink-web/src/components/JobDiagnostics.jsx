import { useEffect, useState } from "react";

import { getJobDiagnostics } from "../services/api";
import { statusMeta } from "../lib/status";

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium" });
const formatDate = (value) => (value ? dateTime.format(new Date(value)) : "—");

function formatDuration(start, end) {
  if (!start || !end) return "—";
  const seconds = Math.max(0, Math.round((new Date(end) - new Date(start)) / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

// Failure types are free text from the worker; most match a result status.
function failureLabel(type) {
  const meta = statusMeta(type);
  return meta.label && meta.label !== type ? meta.label : type.replaceAll("_", " ").toLowerCase();
}

// UC-03 Monitor Scan Jobs: timing and failures grouped by type for one of the
// account's own or shared jobs (GET /jobs/:jobId/diagnostics). Loaded once the
// job has finished, and again if its status changes (a retry, for example).
function JobDiagnostics({ jobId, status }) {
  const [state, setState] = useState({ key: null, data: null, error: "" });
  const key = `${jobId}:${status}`;

  useEffect(() => {
    let cancelled = false;
    getJobDiagnostics(jobId)
      .then((data) => {
        if (!cancelled) setState({ key, data, error: "" });
      })
      .catch((err) => {
        if (!cancelled) setState({ key, data: null, error: err.message });
      });
    return () => {
      cancelled = true;
    };
  }, [jobId, key]);

  if (state.key !== key) return null;
  if (state.error) {
    return (
      <p className="job-diagnostics muted" role="status">
        Diagnostics couldn't be loaded: {state.error}
      </p>
    );
  }

  const { data } = state;
  const failures = Object.entries(data.failuresByType).sort((a, b) => b[1] - a[1]);

  return (
    <div className="job-diagnostics">
      <div>
        <h3 className="admin-subhead">Timeline</h3>
        <dl className="admin-timeline">
          <div>
            <dt>Created</dt>
            <dd>{formatDate(data.createdAt)}</dd>
          </div>
          <div>
            <dt>Started</dt>
            <dd>{formatDate(data.startedAt)}</dd>
          </div>
          <div>
            <dt>Finished</dt>
            <dd>{formatDate(data.completedAt)}</dd>
          </div>
          <div>
            <dt>Took</dt>
            <dd>{formatDuration(data.startedAt, data.completedAt)}</dd>
          </div>
        </dl>
      </div>
      <div>
        <h3 className="admin-subhead">Failures by type</h3>
        {failures.length === 0 ? (
          <p className="muted">No URL failed in this scan.</p>
        ) : (
          <ul className="failure-list">
            {failures.map(([type, count]) => (
              <li key={type}>
                <span>
                  {failureLabel(type)} <code>{type}</code>
                </span>
                <strong>{count}</strong>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default JobDiagnostics;

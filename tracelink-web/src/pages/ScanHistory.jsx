import { useEffect, useId, useState } from "react";

import { ChevronLeft, ChevronRight, CircleAlert, History, LoaderCircle, Play, Plus, RotateCcw } from "lucide-react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { listJobs, listSavedBatches, retryJob } from "../services/api";
import { JOB_STATUS } from "../lib/status";

const PAGE_SIZE = 20;
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function JobProgress({ job }) {
  const percent = job.totalUrls ? Math.round((job.completedUrls / job.totalUrls) * 100) : 0;
  const tone = JOB_STATUS[job.status]?.tone ?? "neutral";
  return (
    <div className="mini-progress">
      <span className={`mini-track tone-${tone}`} aria-hidden="true">
        <span style={{ width: `${percent}%` }} />
      </span>
      <span className="muted">
        {job.completedUrls} / {job.totalUrls}
      </span>
    </div>
  );
}

export function JobStatusPill({ status }) {
  const meta = JOB_STATUS[status] ?? { label: status, tone: "neutral" };
  return <span className={`pill tone-${meta.tone}`}>{meta.label}</span>;
}

// UC-02 alternative flow 1 (added 20261207): batches uploaded with "Save for
// later" wait here until someone starts them. Hidden when there are none.
function SavedBatches({ onScanBatch, workspaces = [] }) {
  const [batches, setBatches] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    listSavedBatches()
      .then((data) => {
        if (!cancelled) setBatches(data.batches);
      })
      .catch(() => {
        if (!cancelled) setBatches([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!batches || batches.length === 0) return null;

  async function start(batch) {
    setBusyId(batch.id);
    setError("");
    try {
      await onScanBatch(batch.id);
    } catch (err) {
      setError(`${batch.sourceFilename}: ${err.message}`);
      setBusyId(null);
    }
  }

  return (
    <section className="panel" aria-labelledby="saved-heading">
      <div className="panel-head">
        <div>
          <h2 id="saved-heading">Saved for later ({batches.length})</h2>
          <p>Uploaded and checked, but not scanned yet.</p>
        </div>
      </div>
      {error && (
        <p className="field-error panel-body" role="alert">
          {error}
        </p>
      )}
      <ul className="m-0 list-none p-0">
        {batches.map((batch) => {
          const archived = batch.workspace?.status === "ARCHIVED";
          // Post-D10: starting a scan follows the workspace's submitScans capability.
          const scope = batch.workspace ? workspaces.find((workspace) => workspace.id === batch.workspace.id) : null;
          const ownerDelegates = scope?.role === "OWNER";
          const blocked = Boolean(scope) && scope.capabilities?.submitScans === false;
          return (
            <li key={batch.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3.5">
              <div className="grid min-w-0 gap-0.5 [overflow-wrap:anywhere]">
                <strong>{batch.sourceFilename}</strong>
                <span className="muted">
                  {batch.validCount} to check · {batch.invalidCount} invalid · {batch.duplicateCount} repeats ·{" "}
                  {batch.workspace ? batch.workspace.name : "Personal"}
                  {batch.targetKeyword ? ` · keyword "${batch.targetKeyword}"` : ""} · saved {dateTime.format(new Date(batch.createdAt))}
                </span>
              </div>
              {archived ? (
                <span className="muted">Workspace archived; restore it to scan.</span>
              ) : blocked ? (
                <span className="muted">
                  {ownerDelegates
                    ? "You own this workspace; an admin or member starts its scans."
                    : "The workspace owner has turned off scanning for members."}
                </span>
              ) : (
                <button type="button" className="button button-primary button-small" onClick={() => start(batch)} disabled={busyId !== null}>
                  <Play size={14} aria-hidden="true" />
                  {busyId === batch.id ? "Starting…" : "Start scan"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ScanHistory({ onOpenJob, onNewScan, onScanBatch, workspaces = [] }) {
  const statusId = useId();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [retrying, setRetrying] = useState(null);
  const [retryError, setRetryError] = useState("");

  useEffect(() => {
    let cancelled = false;
    listJobs({ page, pageSize: PAGE_SIZE, status })
      .then((next) => {
        if (cancelled) return;
        setData(next);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err);
      });
    return () => {
      cancelled = true;
    };
  }, [page, status]);

  async function handleRetry(jobId) {
    setRetrying(jobId);
    setRetryError("");
    try {
      const next = await retryJob(jobId);
      onOpenJob(next.jobId);
    } catch (err) {
      setRetryError(`Job ${jobId} couldn't be retried: ${err.message}`);
      setRetrying(null);
    }
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="page">
      <PageHeader title="Scan history">
        Every scan you started, plus scans saved to workspaces you belong to. Newest first.
      </PageHeader>

      {onScanBatch && <SavedBatches onScanBatch={onScanBatch} workspaces={workspaces} />}

      <section className="panel">
        <div className="toolbar">
          <div className="field">
            <label htmlFor={statusId} className="sr-only">
              Status
            </label>
            <select
              id={statusId}
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All scans</option>
              {Object.entries(JOB_STATUS).map(([value, meta]) => (
                <option key={value} value={value}>
                  {meta.label}
                </option>
              ))}
            </select>
          </div>
          {data && (
            <p className="muted toolbar-count">
              {data.total} scan{data.total === 1 ? "" : "s"}
            </p>
          )}
        </div>

        {retryError && (
          <p className="banner banner-error inset-banner" role="alert">
            {retryError}
          </p>
        )}

        {error ? (
          <div className="panel-body">
            <EmptyState icon={CircleAlert} tone="error" title="Scan history couldn't be loaded">
              {error.message}
            </EmptyState>
          </div>
        ) : !data ? (
          <div className="panel-body">
            <EmptyState icon={LoaderCircle} tone="loading" title="Loading scans" />
          </div>
        ) : data.jobs.length === 0 ? (
          <div className="panel-body">
            <EmptyState
              icon={History}
              title={status ? "No scans with this status" : "No scans yet"}
              action={
                !status && (
                  <button type="button" className="button button-primary" onClick={onNewScan}>
                    <Plus size={16} aria-hidden="true" />
                    New scan
                  </button>
                )
              }
            >
              {status ? "Choose another status to see more." : "Scans appear here as soon as they start."}
            </EmptyState>
          </div>
        ) : (
          <div className="table-scroll table-flush">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">File</th>
                  <th scope="col">Status</th>
                  <th scope="col">Checked</th>
                  <th scope="col">Started</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.jobs.map((job) => (
                  <tr key={job.jobId}>
                    <td>
                      <button type="button" className="row-link" onClick={() => onOpenJob(job.jobId)}>
                        <strong>{job.fileName}</strong>
                        <small>Job {job.jobId}</small>
                      </button>
                    </td>
                    <td>
                      <JobStatusPill status={job.status} />
                    </td>
                    <td>
                      <JobProgress job={job} />
                    </td>
                    <td className="col-time">{dateTime.format(new Date(job.createdAt))}</td>
                    <td className="col-action">
                      <div className="button-row button-row-end">
                        {job.status === "FAILED" && (
                          <button
                            type="button"
                            className="button button-ghost button-small"
                            disabled={retrying === job.jobId}
                            onClick={() => handleRetry(job.jobId)}
                          >
                            <RotateCcw size={14} aria-hidden="true" />
                            {retrying === job.jobId ? "Retrying…" : "Retry"}
                          </button>
                        )}
                        <button type="button" className="button button-secondary button-small" onClick={() => onOpenJob(job.jobId)}>
                          Open
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && data.total > PAGE_SIZE && (
          <nav className="pager" aria-label="Pages">
            <button type="button" className="button button-ghost button-small" disabled={page === 1} onClick={() => setPage(page - 1)}>
              <ChevronLeft size={15} aria-hidden="true" />
              Newer
            </button>
            <span className="muted">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              className="button button-ghost button-small"
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
            >
              Older
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </nav>
        )}
      </section>
    </div>
  );
}

export default ScanHistory;

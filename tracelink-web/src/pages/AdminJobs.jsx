import { useEffect, useId, useState } from "react";

import { CircleAlert, LoaderCircle, RotateCcw, Search, SearchX } from "lucide-react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { getAdminJobDiagnostics, getRevalidationPreview, listAdminJobs, retryAdminJob, revalidateJob } from "../services/api";
import { JOB_STATUS, statusMeta } from "../lib/status";

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const formatDate = (value) => (value ? dateTime.format(new Date(value)) : "—");

function JobStatus({ status }) {
  const meta = JOB_STATUS[status] ?? { label: status, tone: "neutral" };
  return <span className={`pill tone-${meta.tone}`}>{meta.label}</span>;
}

// Failure types are free text from the worker; most match a result status.
function failureLabel(type) {
  const meta = statusMeta(type);
  return meta.label && meta.label !== type ? meta.label : type.replaceAll("_", " ").toLowerCase();
}

// UC-04 Inspect Scan Jobs: internal administrators search any job on the
// platform, read its diagnostics and (D-05) retry a failed job or re-check a
// finished one through the /admin/jobs/:jobId/... endpoints.
function AdminJobs() {
  const jobFieldId = useId();
  const statusFieldId = useId();

  const [draft, setDraft] = useState({ jobId: "", status: "" });
  const [filters, setFilters] = useState({ jobId: "", status: "", run: 0 });
  const [list, setList] = useState({ key: null, jobs: null, nextBeforeId: null, error: null });
  const [moreError, setMoreError] = useState("");
  const [selectedId, setSelectedId] = useState(null);

  const listKey = `${filters.jobId}|${filters.status}|${filters.run}`;

  useEffect(() => {
    let cancelled = false;
    listAdminJobs({ jobId: filters.jobId, status: filters.status })
      .then((data) => {
        if (!cancelled) setList({ key: listKey, jobs: data.jobs, nextBeforeId: data.nextBeforeId, error: null });
      })
      .catch((err) => {
        if (!cancelled) setList({ key: listKey, jobs: null, nextBeforeId: null, error: err });
      });
    return () => {
      cancelled = true;
    };
  }, [filters, listKey]);

  const loading = list.key !== listKey;
  const jobs = loading ? null : list.jobs;

  function handleSearch(event) {
    event.preventDefault();
    setMoreError("");
    setFilters((current) => ({ jobId: draft.jobId, status: draft.status, run: current.run + 1 }));
  }

  function handleClear() {
    setDraft({ jobId: "", status: "" });
    setMoreError("");
    setFilters((current) => ({ jobId: "", status: "", run: current.run + 1 }));
  }

  async function loadMore() {
    setMoreError("");
    try {
      const data = await listAdminJobs({ jobId: filters.jobId, status: filters.status, beforeId: list.nextBeforeId });
      setList((current) => ({ ...current, jobs: [...current.jobs, ...data.jobs], nextBeforeId: data.nextBeforeId }));
    } catch (err) {
      setMoreError(err.message);
    }
  }

  const filtered = Boolean(filters.jobId || filters.status);

  return (
    <div className="page">
      <PageHeader title="Job inspection">
        Search scan jobs across every account, open a job's diagnostics, and retry a failed job or re-check the failed and
        out-of-date links of a finished one.
      </PageHeader>

      <div className="admin-jobs">
        <section className="panel" aria-labelledby="admin-jobs-heading">
          <div className="panel-head">
            <div>
              <h2 id="admin-jobs-heading">Scan jobs</h2>
              <p>Newest first. Search by job ID, or filter by status.</p>
            </div>
          </div>

          <form className="inline-form" onSubmit={handleSearch} noValidate>
            <div className="field">
              <label htmlFor={jobFieldId}>Job ID</label>
              <input
                id={jobFieldId}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="e.g. 42"
                value={draft.jobId}
                onChange={(event) => setDraft((current) => ({ ...current, jobId: event.target.value.replace(/\D/g, "") }))}
              />
            </div>
            <div className="field">
              <label htmlFor={statusFieldId}>Status</label>
              <select
                id={statusFieldId}
                value={draft.status}
                onChange={(event) => setDraft((current) => ({ ...current, status: event.target.value }))}
              >
                <option value="">Any status</option>
                {Object.entries(JOB_STATUS).map(([value, meta]) => (
                  <option key={value} value={value}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="button button-primary">
              <Search size={16} aria-hidden="true" />
              Search
            </button>
            {filtered && (
              <button type="button" className="button button-ghost" onClick={handleClear}>
                Clear
              </button>
            )}
          </form>

          {list.error && !loading ? (
            <div className="panel-body">
              <EmptyState icon={CircleAlert} tone="error" title="Jobs couldn't be loaded">
                {list.error.status === 403 ? "This screen is for internal administrator accounts." : list.error.message}
              </EmptyState>
            </div>
          ) : !jobs ? (
            <div className="panel-body">
              <EmptyState icon={LoaderCircle} tone="loading" title="Loading jobs" />
            </div>
          ) : jobs.length === 0 ? (
            <div className="panel-body">
              <EmptyState icon={SearchX} title={filters.jobId ? `No job ${filters.jobId}` : "No jobs found"}>
                {filtered ? "Try another job ID or status." : "No scan jobs have been created yet."}
              </EmptyState>
            </div>
          ) : (
            <div className="table-scroll table-flush">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Job</th>
                    <th scope="col">Status</th>
                    <th scope="col">Checked</th>
                    <th scope="col">Created</th>
                    <th scope="col">
                      <span className="sr-only">Action</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.map((job) => {
                    const active = selectedId === job.jobId;
                    return (
                      <tr key={job.jobId} className={active ? "is-selected" : undefined}>
                        <td>
                          <strong>Job {job.jobId}</strong>
                        </td>
                        <td>
                          <JobStatus status={job.status} />
                        </td>
                        <td className="admin-progress">
                          {job.completedUrls} / {job.totalUrls}
                        </td>
                        <td className="col-time">{formatDate(job.createdAt)}</td>
                        <td className="col-action">
                          <button
                            type="button"
                            className={`button button-small ${active ? "button-primary" : "button-secondary"}`}
                            aria-pressed={active}
                            onClick={() => setSelectedId(job.jobId)}
                          >
                            {active ? "Inspecting" : "Inspect"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {(list.nextBeforeId && !loading) || moreError ? (
            <div className="panel-foot">
              {moreError && (
                <p className="field-error" role="alert">
                  {moreError}
                </p>
              )}
              {list.nextBeforeId && !loading && (
                <button type="button" className="button button-ghost" onClick={loadMore}>
                  Show older jobs
                </button>
              )}
            </div>
          ) : null}
        </section>

        <JobDiagnostics
          key={selectedId ?? "none"}
          jobId={selectedId}
          onStarted={(nextId) => {
            setFilters((current) => ({ ...current, run: current.run + 1 }));
            setSelectedId(nextId);
          }}
        />
      </div>
    </div>
  );
}

function JobDiagnostics({ jobId, onStarted }) {
  const [state, setState] = useState({ data: null, error: null });

  useEffect(() => {
    if (!jobId) return undefined;
    let cancelled = false;
    getAdminJobDiagnostics(jobId)
      .then((data) => {
        if (!cancelled) setState({ data, error: null });
      })
      .catch((err) => {
        if (!cancelled) setState({ data: null, error: err });
      });
    return () => {
      cancelled = true;
    };
  }, [jobId]);

  if (!jobId) {
    return (
      <section className="panel admin-diagnostics" aria-label="Job diagnostics">
        <div className="panel-body">
          <EmptyState icon={Search} title="Select a job">
            Choose Inspect on any job to see its timestamps, progress and failures by type.
          </EmptyState>
        </div>
      </section>
    );
  }

  const { data, error } = state;
  const failures = data ? Object.entries(data.failuresByType).sort((a, b) => b[1] - a[1]) : [];
  const failedUrls = failures.reduce((sum, [, count]) => sum + count, 0);
  const remaining = data ? Math.max(data.totalUrls - data.completedUrls, 0) : 0;

  return (
    <section className="panel admin-diagnostics" aria-labelledby="diagnostics-heading">
      <div className="panel-head">
        <div>
          <h2 id="diagnostics-heading">Job {jobId}</h2>
          <p>Diagnostics</p>
        </div>
        {data && <JobStatus status={data.status} />}
      </div>

      {error ? (
        <div className="panel-body">
          <EmptyState icon={CircleAlert} tone="error" title="Diagnostics couldn't be loaded">
            {error.status === 404 ? "This job no longer exists." : error.message}
          </EmptyState>
        </div>
      ) : !data ? (
        <div className="panel-body">
          <EmptyState icon={LoaderCircle} tone="loading" title="Loading diagnostics" />
        </div>
      ) : (
        <>
          <dl className="count-grid">
            <div>
              <dt>URLs in job</dt>
              <dd>{data.totalUrls}</dd>
            </div>
            <div>
              <dt>Checked</dt>
              <dd>{data.completedUrls}</dd>
            </div>
            <div>
              <dt>Working</dt>
              <dd className={data.operationalUrls ? "text-ok" : undefined}>{data.operationalUrls}</dd>
            </div>
            <div>
              <dt>Failed</dt>
              <dd className={failedUrls ? "text-error" : undefined}>{failedUrls}</dd>
            </div>
            <div>
              <dt>Not checked yet</dt>
              <dd>{remaining}</dd>
            </div>
          </dl>

          <div className="panel-body admin-diagnostics-body">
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
                <dt>Completed</dt>
                <dd>{formatDate(data.completedAt)}</dd>
              </div>
            </dl>
          </div>

          <AdminJobActions jobId={jobId} status={data.status} onStarted={onStarted} />

          <div>
            <h3 className="admin-subhead">Failures by type</h3>
            {failures.length === 0 ? (
              <p className="muted">No failed URLs in this job.</p>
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
        </>
      )}
    </section>
  );
}

// D-05 administrator actions. Retry restarts a failed job; a re-check scans
// only the failed, unsuitable or out-of-date links of a finished one.
function AdminJobActions({ jobId, status, onStarted }) {
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (status !== "COMPLETED") return undefined;
    let cancelled = false;
    getRevalidationPreview(jobId, { admin: true })
      .then((data) => {
        if (!cancelled) setPreview(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [jobId, status]);

  if (status !== "FAILED" && status !== "COMPLETED") return null;

  async function run(action) {
    setBusy(true);
    setError("");
    try {
      const next = action === "retry" ? await retryAdminJob(jobId) : await revalidateJob(jobId, { admin: true });
      onStarted(next.jobId);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const eligible = preview?.eligibleUrlIds.length ?? 0;
  const blocker = !preview
    ? ""
    : preview.personalOwnerInactive
      ? "The account that uploaded this file is no longer active."
      : preview.batchActive || preview.scopeOverlap
        ? "Another scan of this file is running."
        : preview.retryLimitReached
          ? "This job is already a re-check of a re-check."
          : "";

  return (
    <div className="admin-actions">
      <h3 className="admin-subhead">Actions</h3>
      {status === "FAILED" ? (
        <>
          <p className="muted">The job stopped before finishing. A retry starts a new job for the same file.</p>
          <button type="button" className="button button-secondary button-small" disabled={busy} onClick={() => run("retry")}>
            <RotateCcw size={14} aria-hidden="true" />
            {busy ? "Retrying…" : "Retry job"}
          </button>
        </>
      ) : !preview ? (
        !error && <p className="muted">Checking what a re-check would cover…</p>
      ) : preview.retryJobId ? (
        <p className="muted">
          Already re-checked as{" "}
          <button type="button" className="link-button" onClick={() => onStarted(preview.retryJobId)}>
            job {preview.retryJobId}
          </button>
          .
        </p>
      ) : !eligible ? (
        <p className="muted">
          No link needs a re-check
          {preview.freshUrlIds.length > 0 && `: ${preview.freshUrlIds.length === 1 ? "1 link is" : `${preview.freshUrlIds.length} links are`} still fresh`}.
        </p>
      ) : (
        <>
          <p className="muted">
            {eligible === 1 ? "1 link qualifies" : `${eligible} links qualify`} for a re-check
            {preview.freshUrlIds.length > 0 && `; ${preview.freshUrlIds.length} still fresh`}.{blocker && ` ${blocker}`}
          </p>
          <button
            type="button"
            className="button button-secondary button-small"
            disabled={busy || Boolean(blocker)}
            onClick={() => run("revalidate")}
          >
            <RotateCcw size={14} aria-hidden="true" />
            {busy ? "Starting…" : "Re-check links"}
          </button>
        </>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export default AdminJobs;

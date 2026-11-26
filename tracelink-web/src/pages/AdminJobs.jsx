import { useEffect, useId, useState } from "react";

import { CircleAlert, LoaderCircle, Search, SearchX } from "lucide-react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { getAdminJobDiagnostics, listAdminJobs } from "../services/api";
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
// platform and read its diagnostics. Read-only; the API has no admin retry or
// refresh yet (GET /admin/jobs, GET /admin/jobs/:jobId/diagnostics).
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
        Search scan jobs across every account and open a job's diagnostics. This screen is read-only: administrator
        retry and stale-result refresh aren't available from the API yet.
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

        <JobDiagnostics key={selectedId ?? "none"} jobId={selectedId} />
      </div>
    </div>
  );
}

function JobDiagnostics({ jobId }) {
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

export default AdminJobs;

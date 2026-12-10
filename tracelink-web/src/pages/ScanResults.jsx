import { useCallback, useEffect, useId, useState } from "react";

import {
  CircleAlert,
  Download,
  ExternalLink,
  ListChecks,
  LoaderCircle,
  PanelRightOpen,
  Plus,
  RotateCcw,
  Search,
} from "lucide-react";

import EmptyState from "../components/EmptyState";
import JobDiagnostics from "../components/JobDiagnostics";
import JobLookup from "../components/JobLookup";
import PageHeader from "../components/PageHeader";
import ResultDrawer from "../components/ResultDrawer";
import RouteTrace from "../components/RouteTrace";
import StatusBadge from "../components/StatusBadge";
import { downloadJobExport, getJobResults, getRevalidationPreview, retryJob, revalidateJob } from "../services/api";
import {
  FINDING_LABELS,
  FINDING_OPTIONS,
  JOB_STATUS,
  STATUS_GROUPS,
  STATUS_ORDER,
  groupFilter,
  groupForFilter,
  statusMeta,
} from "../lib/status";

// A summary number that also filters the table to the rows it counts.
function StatButton({ label, value, tone, groupKey, statusFilter, onFilter }) {
  const filter = groupFilter(groupKey);
  const isOn = statusFilter === filter;
  return (
    <button
      type="button"
      className={`stat stat-button${isOn ? " is-on" : ""}`}
      aria-pressed={isOn}
      disabled={!value}
      onClick={() => onFilter(isOn ? "" : filter)}
      title={value ? (isOn ? "Show all rows" : `Show only these ${value} rows`) : "Nothing to show"}
    >
      <span className="stat-label">{label}</span>
      {/* Keyed so a changed number remounts and plays its one-time glow. */}
      <span key={value} className={`stat-value${tone && value ? ` text-${tone}` : ""}`}>{value}</span>
      {value > 0 && <span className="stat-action">{isOn ? "Showing these rows" : "View rows"}</span>}
    </button>
  );
}

// AI classification filter (SRS FR-7.2). Values match the API's ai=FIELD:VALUE.
const AI_FILTER_GROUPS = [
  {
    label: "Relevance",
    options: [
      { value: "RELEVANCE:RELEVANT", label: "Relevant" },
      { value: "RELEVANCE:PARTIAL", label: "Partly relevant" },
      { value: "RELEVANCE:IRRELEVANT", label: "Not relevant" },
    ],
  },
  {
    label: "Content quality",
    options: [
      { value: "QUALITY:GOOD", label: "Good quality" },
      { value: "QUALITY:FAIR", label: "Fair quality" },
      { value: "QUALITY:POOR", label: "Poor quality" },
    ],
  },
  {
    label: "Keyword alignment",
    options: [
      { value: "ALIGNMENT:ALIGNED", label: "Aligned" },
      { value: "ALIGNMENT:PARTIAL", label: "Partly aligned" },
      { value: "ALIGNMENT:NOT_ALIGNED", label: "Not aligned" },
    ],
  },
  {
    label: "Spam signals",
    options: [
      { value: "SPAM:PRESENT", label: "Spam signals present" },
      { value: "SPAM:ABSENT", label: "No spam signals" },
    ],
  },
  {
    label: "Evaluation",
    options: [
      { value: "EVALUATION:NONE", label: "Not evaluated" },
      { value: "EVALUATION:FAILED", label: "Evaluation failed" },
    ],
  },
];

const POLL_MS = 1500;
const FINISHED = new Set(["COMPLETED", "FAILED"]);

const timeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: "short" });
const dateTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function formatDate(value, format = dateTimeFormat) {
  return value ? format.format(new Date(value)) : "—";
}

// D-05: why a selective re-check can't start right now, from the preview.
function recheckBlocker(preview) {
  if (preview.workspaceArchived) return "This workspace is archived, so its scans can't be re-checked.";
  if (preview.permissionCode === "WORKSPACE_OWNER_DELEGATION_REQUIRED") {
    return "As this workspace's owner, you leave re-checks to its admins and members.";
  }
  if (preview.permissionDisabled) return "The workspace owner has turned off re-checking for members.";
  if (preview.personalOwnerInactive) return "The person who uploaded this file no longer has an active account.";
  if (preview.batchActive) return "Another scan of this file is running. Wait for it to finish.";
  if (preview.scopeOverlap) return "An active scan already covers some of these URLs.";
  if (preview.retryLimitReached) return "This job is already a re-check of a re-check, the most TraceLink allows.";
  if (!preview.eligibleUrlIds.length) return "Every URL is still fresh, so there's nothing to re-check.";
  return "";
}

// Shows what a re-check of a finished job would scan, and starts it. The page
// loads the preview once (it also tells the page whether you own the workspace).
function RecheckPanel({ jobId, preview, onOpenJob }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!preview) return null;

  async function start() {
    setBusy(true);
    setError("");
    try {
      const next = await revalidateJob(jobId);
      onOpenJob(next.jobId);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const eligible = preview.eligibleUrlIds.length;
  const fresh = preview.freshUrlIds.length;
  const blocker = recheckBlocker(preview);

  // Post-D10: owners monitor; re-checks are delegated, so no button for them.
  if (preview.permissionCode === "WORKSPACE_OWNER_DELEGATION_REQUIRED") {
    return (
      <div className="recheck" role="note">
        <p className="muted">
          {eligible > 0
            ? `${eligible === 1 ? "1 link qualifies" : `${eligible} links qualify`} for a re-check. As this workspace's owner, you leave re-checks to its admins and members; you can assign links for review from each row's details.`
            : "Every link is still fresh. As this workspace's owner, re-checks are left to its admins and members."}
        </p>
      </div>
    );
  }

  return (
    <div className="recheck" role="group" aria-label="Re-check links">
      <p className="muted">
        {preview.retryJobId ? (
          <>
            This job was already re-checked as{" "}
            <button type="button" className="link-button" onClick={() => onOpenJob(preview.retryJobId)}>
              job {preview.retryJobId}
            </button>
            .
          </>
        ) : (
          <>
            A re-check scans only the {eligible === 1 ? "1 URL" : `${eligible} URLs`} that failed, didn't fit the
            evaluation, or whose saved result is out of date
            {fresh > 0 && `; ${fresh === 1 ? "1 URL is" : `${fresh} URLs are`} still fresh and reused as they are`}. It starts
            a new job and leaves these results as they are.
          </>
        )}
        {!preview.retryJobId && blocker && <span> {blocker}</span>}
        {error && <span className="field-error"> {error}</span>}
      </p>
      {!preview.retryJobId && (
        <button type="button" className="button button-secondary button-small" disabled={busy || Boolean(blocker)} onClick={start}>
          <RotateCcw size={14} aria-hidden="true" />
          {busy ? "Starting…" : "Re-check links"}
        </button>
      )}
    </div>
  );
}

// App renders this page with key={jobId}, so opening another job starts from
// fresh state instead of resetting it inside an effect.
function ScanResults({ jobId, workspaces, onOpenJob, onNewScan }) {
  const searchId = useId();
  const statusId = useId();
  const findingId = useId();
  const aiId = useId();

  const [job, setJob] = useState(null);
  const [error, setError] = useState(null);
  const [reloadCount, setReloadCount] = useState(0);

  const [statusFilter, setStatusFilter] = useState("");
  const [findingFilter, setFindingFilter] = useState("");
  const [aiFilter, setAiFilter] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [view, setView] = useState("links");
  const [openResult, setOpenResult] = useState(null);

  const [exportingFormat, setExportingFormat] = useState("");
  const [exportError, setExportError] = useState("");
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState("");
  // D-05 preview, loaded once the job has finished. Post-D10: its permissionCode
  // WORKSPACE_OWNER_DELEGATION_REQUIRED means you own this scan's workspace, so
  // retries, re-checks and reviews are delegated to its admins and members.
  const [recheck, setRecheck] = useState({ key: null, preview: null });
  const jobStatus = job?.status;
  const finished = jobStatus === "COMPLETED" || jobStatus === "FAILED";
  useEffect(() => {
    if (!jobId || !finished) return undefined;
    let cancelled = false;
    getRevalidationPreview(jobId)
      .then((data) => {
        if (!cancelled) setRecheck({ key: `${jobId}:${jobStatus}`, preview: data });
      })
      .catch(() => {
        // Optional: without a preview the re-check panel stays hidden.
      });
    return () => {
      cancelled = true;
    };
  }, [jobId, jobStatus, finished]);
  const recheckPreview = recheck.key === `${jobId}:${jobStatus}` ? recheck.preview : null;
  const ownerView = recheckPreview?.permissionCode === "WORKSPACE_OWNER_DELEGATION_REQUIRED";

  useEffect(() => {
    const timeoutId = setTimeout(() => setSearchTerm(searchInput.trim()), 300);
    return () => clearTimeout(timeoutId);
  }, [searchInput]);

  // Poll until the job finishes. A chained timeout never overlaps requests.
  useEffect(() => {
    if (!jobId) return undefined;

    let cancelled = false;
    let timeoutId;

    async function load() {
      try {
        const data = await getJobResults(jobId, { status: statusFilter, finding: findingFilter, ai: aiFilter, q: searchTerm });
        if (cancelled) return;
        setJob(data);
        setError(null);
        if (!FINISHED.has(data.status)) timeoutId = setTimeout(load, POLL_MS);
      } catch (err) {
        if (!cancelled) setError(err);
      }
    }

    load();
    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [jobId, statusFilter, findingFilter, aiFilter, searchTerm, reloadCount]);

  const closeDrawer = useCallback(() => setOpenResult(null), []);
  const activeFilters = { status: statusFilter, finding: findingFilter, ai: aiFilter, q: searchTerm };
  const hasActiveFilters = Boolean(statusFilter || findingFilter || aiFilter || searchTerm);

  function clearFilters() {
    setStatusFilter("");
    setFindingFilter("");
    setAiFilter("");
    setSearchInput("");
    setSearchTerm("");
  }

  function retryLoad() {
    setError(null);
    setReloadCount((count) => count + 1);
  }

  async function handleRetryJob() {
    setRetrying(true);
    setRetryError("");
    try {
      const next = await retryJob(jobId);
      onOpenJob(next.jobId);
    } catch (err) {
      setRetryError(err.message);
      setRetrying(false);
    }
  }

  async function handleExport(format) {
    setExportError("");
    setExportingFormat(format);
    try {
      await downloadJobExport(jobId, format, activeFilters);
    } catch (err) {
      setExportError(err.message || "The export didn't download. Try again.");
    } finally {
      setExportingFormat("");
    }
  }

  const header = (
    <PageHeader title="Scan results" actions={<JobLookup onOpenJob={onOpenJob} compact />}>
      Every row of the uploaded file. Open a row for full details and manual review.
    </PageHeader>
  );

  if (!jobId) {
    return (
      <div className="page">
        {header}
        <EmptyState
          icon={ListChecks}
          title="No scan open"
          action={
            <button type="button" className="button button-primary" onClick={onNewScan}>
              <Plus size={16} aria-hidden="true" />
              New scan
            </button>
          }
        >
          Open a scan from Scan history, enter a job number above, or start a new scan.
        </EmptyState>
      </div>
    );
  }

  if (!job) {
    const notFound = error?.status === 404;
    return (
      <div className="page">
        {header}
        {error ? (
          <EmptyState
            icon={CircleAlert}
            tone="error"
            title={notFound ? `Job ${jobId} isn't available` : `Job ${jobId} couldn't be loaded`}
            action={
              !notFound && (
                <button type="button" className="button button-secondary" onClick={retryLoad}>
                  Try again
                </button>
              )
            }
          >
            {notFound
              ? "Check the job number. You can open your own scans and scans saved to a workspace you belong to."
              : error.message}
          </EmptyState>
        ) : (
          <EmptyState icon={LoaderCircle} tone="loading" title={`Loading job ${jobId}`}>
            Fetching results from TraceLink.
          </EmptyState>
        )}
      </div>
    );
  }

  const summary = job.summary ?? {};
  const results = job.results ?? [];
  const totalRows = summary.totalRows ?? 0;
  const checked = summary.scannedCount ?? 0;
  const toCheck = job.totalUrls ?? 0;
  const percent = toCheck > 0 ? Math.round((checked / toCheck) * 100) : 0;
  const isRunning = !FINISHED.has(job.status);
  const jobState = JOB_STATUS[job.status] ?? { label: job.status, tone: "neutral" };
  const byStatus = summary.byStatus ?? {};
  const tally = STATUS_ORDER.filter((status) => byStatus[status] > 0).map((status) => ({ status, count: byStatus[status] }));
  const needsWork = STATUS_ORDER.filter((status) => ["error", "warn"].includes(statusMeta(status).tone)).reduce(
    (sum, status) => sum + (byStatus[status] ?? 0),
    0
  );

  return (
    <div className="page">
      {header}

      <section className="panel job" aria-labelledby="job-title">
        <div className="job-head">
          <div className="job-title-block">
            <h2 id="job-title" className="job-file">
              {job.fileName ?? `Batch ${job.batchId}`}
            </h2>
            <p className="job-sub">
              Job {job.jobId}, batch {job.batchId}, started {formatDate(job.startedAt)}
              {job.retryOfJobId && (
                <>
                  {" · re-check of "}
                  <button type="button" className="link-button" onClick={() => onOpenJob(job.retryOfJobId)}>
                    job {job.retryOfJobId}
                  </button>
                </>
              )}
            </p>
          </div>
          <div className="job-actions">
            <span className={`pill tone-${jobState.tone}`}>
              {isRunning && <LoaderCircle size={14} className="spin" aria-hidden="true" />}
              {jobState.label}
            </span>
            {job.status === "FAILED" && !ownerView && (
              <button type="button" className="button button-primary button-small" disabled={retrying} onClick={handleRetryJob}>
                <RotateCcw size={14} aria-hidden="true" />
                {retrying ? "Retrying…" : "Retry scan"}
              </button>
            )}
          </div>
        </div>

        {job.status === "FAILED" && (
          <p className="banner banner-error job-banner" role="status">
            This scan stopped before finishing.{" "}
            {ownerView
              ? "As this workspace's owner, ask one of its admins or members to retry it."
              : "Retrying starts a new job for the same file; these results stay as they are."}
            {retryError && <span> {retryError}</span>}
          </p>
        )}
        {job.status === "COMPLETED" && needsWork > 0 && (
          <p className="job-note muted">
            The scan finished. {needsWork === 1 ? "1 URL needs" : `${needsWork} URLs need`} attention; that's a result, not a failure.
          </p>
        )}
        {job.status === "COMPLETED" && <RecheckPanel jobId={job.jobId} preview={recheckPreview} onOpenJob={onOpenJob} />}

        <div className="progress">
          <div className="progress-meta">
            <span>
              <strong key={checked}>{checked}</strong> of {toCheck} URLs checked
            </span>
            <span>{percent}%</span>
          </div>
          <div
            className={`progress-track tone-${jobState.tone}${isRunning ? " is-running" : ""}`}
            role="progressbar"
            aria-label="URLs checked"
            aria-valuemin={0}
            aria-valuemax={toCheck}
            aria-valuenow={checked}
          >
            <span className="progress-fill" style={{ width: `${percent}%` }} />
          </div>
        </div>

        <div className="stats" role="group" aria-label="Scan summary">
          <div className="stat">
            <span className="stat-label">Rows in file</span>
            <span key={totalRows} className="stat-value">{totalRows}</span>
          </div>
          <StatButton
            label="Working"
            value={byStatus.OPERATIONAL ?? 0}
            tone="ok"
            groupKey="working"
            statusFilter={statusFilter}
            onFilter={setStatusFilter}
          />
          <StatButton
            label="Need attention"
            value={needsWork}
            tone="error"
            groupKey="attention"
            statusFilter={statusFilter}
            onFilter={setStatusFilter}
          />
          <div className="stat">
            <span className="stat-label">Pages read</span>
            <span key={summary.analyzedCount ?? 0} className="stat-value">{summary.analyzedCount ?? 0}</span>
          </div>
          <StatButton
            label="Not checked"
            value={(byStatus.INVALID ?? 0) + (byStatus.DUPLICATE ?? 0)}
            groupKey="unchecked"
            statusFilter={statusFilter}
            onFilter={setStatusFilter}
          />
        </div>

        {tally.length > 0 && (
          <div className="tally">
            <div className="tally-bar" aria-hidden="true">
              {tally.map(({ status, count }) => (
                <span key={status} className={`tally-seg tone-${statusMeta(status).tone}`} style={{ flexGrow: count }} />
              ))}
            </div>
            <ul className="tally-legend" aria-label="Filter by status">
              {tally.map(({ status, count }) => {
                const isOn = statusFilter === status;
                return (
                  <li key={status}>
                    <button
                      type="button"
                      className={`tally-key${isOn ? " is-on" : ""}`}
                      aria-pressed={isOn}
                      onClick={() => setStatusFilter(isOn ? "" : status)}
                    >
                      <StatusBadge status={status} />
                      <span className="tally-count">{count}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {!isRunning && <JobDiagnostics jobId={job.jobId} status={job.status} />}
      </section>

      {error && (
        <p className="banner banner-error" role="alert">
          <CircleAlert size={16} aria-hidden="true" />
          <span>Live updates stopped: {error.message}</span>
          <button type="button" className="link-button" onClick={retryLoad}>
            Resume
          </button>
        </p>
      )}

      <section className="panel results" aria-labelledby="results-heading">
        <div className="panel-head">
          <div>
            <h2 id="results-heading">URLs</h2>
            <p aria-live="polite">
              Showing {results.length} of {totalRows} rows
              {hasActiveFilters ? ". Exports include only these rows." : "."}
            </p>
          </div>
          <div className="export-actions">
            <button type="button" className="button button-secondary" disabled={Boolean(exportingFormat)} onClick={() => handleExport("csv")}>
              <Download size={15} aria-hidden="true" />
              {exportingFormat === "csv" ? "Exporting…" : "Export CSV"}
            </button>
            <button type="button" className="button button-secondary" disabled={Boolean(exportingFormat)} onClick={() => handleExport("xlsx")}>
              <Download size={15} aria-hidden="true" />
              {exportingFormat === "xlsx" ? "Exporting…" : "Export XLSX"}
            </button>
          </div>
        </div>

        <div className="toolbar">
          <div className="field field-search">
            <label htmlFor={searchId} className="sr-only">
              Search URLs or page titles
            </label>
            <span className="input-with-icon">
              <Search size={15} aria-hidden="true" />
              <input
                id={searchId}
                type="search"
                placeholder="Search URLs or page titles"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </span>
          </div>
          <div className="field">
            <label htmlFor={statusId} className="sr-only">
              Status
            </label>
            <select id={statusId} value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="">All statuses</option>
              <optgroup label="Groups">
                {Object.entries(STATUS_GROUPS).map(([key, group]) => (
                  <option key={key} value={groupFilter(key)}>
                    {group.label} ({group.statuses.reduce((sum, status) => sum + (byStatus[status] ?? 0), 0)})
                  </option>
                ))}
              </optgroup>
              <optgroup label="Single status">
                {STATUS_ORDER.map((status) => (
                  <option key={status} value={status}>
                    {statusMeta(status).label} ({byStatus[status] ?? 0})
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
          <div className="field">
            <label htmlFor={findingId} className="sr-only">
              Page finding
            </label>
            <select id={findingId} value={findingFilter} onChange={(event) => setFindingFilter(event.target.value)}>
              <option value="">All page findings</option>
              {FINDING_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label} ({summary.findings?.[option.value] ?? 0})
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor={aiId} className="sr-only">
              AI evaluation
            </label>
            {/* SRS FR-7.2: filter by AI classification (added 20261207). */}
            <select id={aiId} value={aiFilter} onChange={(event) => setAiFilter(event.target.value)}>
              <option value="">All AI evaluations</option>
              {AI_FILTER_GROUPS.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label} ({summary.ai?.[option.value] ?? 0})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          {hasActiveFilters && (
            <button type="button" className="button button-ghost" onClick={clearFilters}>
              Clear filters
            </button>
          )}
        </div>

        {exportError && (
          <p className="field-error toolbar-error" role="alert">
            {exportError}
          </p>
        )}

        {groupForFilter(statusFilter) && (
          <p className="group-hint" role="status">
            <strong>{STATUS_GROUPS[groupForFilter(statusFilter)].label}:</strong>{" "}
            {STATUS_GROUPS[groupForFilter(statusFilter)].hint}
          </p>
        )}

        <div className="tabs" role="tablist" aria-label="Result view">
          <button type="button" role="tab" aria-selected={view === "links"} className={view === "links" ? "is-active" : ""} onClick={() => setView("links")}>
            Link check
          </button>
          <button type="button" role="tab" aria-selected={view === "page"} className={view === "page" ? "is-active" : ""} onClick={() => setView("page")}>
            Page content
          </button>
        </div>

        {results.length === 0 ? (
          <div className="panel-body">
            <EmptyState
              icon={hasActiveFilters ? Search : LoaderCircle}
              title={hasActiveFilters ? "No rows match these filters" : "No results yet"}
              action={
                hasActiveFilters && (
                  <button type="button" className="button button-secondary" onClick={clearFilters}>
                    Clear filters
                  </button>
                )
              }
            >
              {hasActiveFilters ? "Try another search, status, finding or AI evaluation." : "Rows appear here as each URL is checked."}
            </EmptyState>
          </div>
        ) : (
          <div className="table-scroll table-flush" tabIndex={0} role="region" aria-label="Results table">
            {view === "links" ? (
              <LinkTable results={results} onOpen={setOpenResult} />
            ) : (
              <PageTable results={results} onOpen={setOpenResult} />
            )}
          </div>
        )}
      </section>

      {openResult && (
        <ResultDrawer
          key={openResult}
          resultId={openResult}
          workspaces={workspaces}
          onClose={closeDrawer}
          onOpenJob={onOpenJob}
          ownerView={ownerView}
        />
      )}
    </div>
  );
}

function UrlCell({ result }) {
  if (result.inputStatus === "INVALID") {
    return (
      <span className="url" title={result.originalUrl}>
        {result.originalUrl}
      </span>
    );
  }
  const href = result.normalizedUrl || result.originalUrl;
  return (
    <a className="url url-link" href={href} target="_blank" rel="noreferrer" title={href}>
      <span>{result.originalUrl}</span>
      <ExternalLink size={12} aria-hidden="true" />
    </a>
  );
}

function DetailsButton({ result, onOpen }) {
  if (!result.resultId || !result.checkedAt) return <span className="muted">—</span>;
  return (
    <button
      type="button"
      className="button button-ghost button-small"
      onClick={() => onOpen(result.resultId)}
      aria-label={`Details for row ${result.rowNumber}`}
    >
      <PanelRightOpen size={14} aria-hidden="true" />
      Details
    </button>
  );
}

function noteFor(result) {
  if (result.invalidReason) return result.invalidReason;
  if (result.duplicateOfRow) return `Same as row ${result.duplicateOfRow}`;
  if (result.failureDetail) return result.failureDetail;
  if (result.failureType) {
    const words = result.failureType.toLowerCase().replace(/_/g, " ");
    return words.charAt(0).toUpperCase() + words.slice(1);
  }
  return null;
}

function LinkTable({ results, onOpen }) {
  return (
    <table className="data-table">
      <thead>
        <tr>
          <th scope="col" className="col-num">Row</th>
          <th scope="col">URL</th>
          <th scope="col">Status</th>
          <th scope="col" className="col-num">HTTP</th>
          <th scope="col" className="col-route">Route</th>
          <th scope="col" className="col-num">Time</th>
          <th scope="col" className="col-note">Note</th>
          <th scope="col">Checked</th>
          <th scope="col">
            <span className="sr-only">Details</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {results.map((result) => {
          const note = noteFor(result);
          return (
            <tr key={result.urlId}>
              <td className="col-num muted">{result.rowNumber}</td>
              <td className="col-url">
                <UrlCell result={result} />
              </td>
              <td>
                {/* D-03: status is the effective one; show the automated result when a review changed it. */}
                <span className="stacked">
                  <StatusBadge status={result.effectiveStatus ?? result.status} />
                  {result.originalStatus && result.originalStatus !== (result.effectiveStatus ?? result.status) && (
                    <small className="muted">Reviewed · was {statusMeta(result.originalStatus).label}</small>
                  )}
                </span>
              </td>
              <td className="col-num">
                <span className="code">{result.httpStatus ?? "—"}</span>
              </td>
              <td className="col-route">
                <RouteTrace result={result} />
              </td>
              <td className="col-num muted">{result.responseTimeMs != null ? `${result.responseTimeMs} ms` : "—"}</td>
              <td className="col-note">{note ?? <span className="muted">—</span>}</td>
              <td className="col-time">{formatDate(result.checkedAt, timeFormat)}</td>
              <td className="col-action">
                <DetailsButton result={result} onOpen={onOpen} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function PageTable({ results, onOpen }) {
  return (
    <table className="data-table">
      <thead>
        <tr>
          <th scope="col" className="col-num">Row</th>
          <th scope="col">URL</th>
          <th scope="col">Title</th>
          <th scope="col">Meta description</th>
          <th scope="col" className="col-num">H1</th>
          <th scope="col" className="col-num">Links</th>
          <th scope="col">Findings</th>
          <th scope="col">
            <span className="sr-only">Details</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {results.map((result) => (
          <tr key={result.urlId}>
            <td className="col-num muted">{result.rowNumber}</td>
            <td className="col-url">
              <UrlCell result={result} />
            </td>
            {result.analysisStatus ? (
              <>
                <td className="col-title">{result.pageTitle ?? <span className="muted">None</span>}</td>
                <td className="col-meta">{result.metaDescription ?? <span className="muted">None</span>}</td>
                <td className="col-num">{result.h1Count ?? "—"}</td>
                <td className="col-num">{result.linkCount ?? "—"}</td>
                <td className="col-findings">
                  {result.findings.length === 0 ? (
                    <span className="pill tone-ok">No issues</span>
                  ) : (
                    result.findings.map((finding) => (
                      <span key={finding} className="pill tone-warn finding">
                        {FINDING_LABELS[finding] ?? finding}
                      </span>
                    ))
                  )}
                </td>
              </>
            ) : (
              <td colSpan={5} className="muted">
                {!result.checkedAt
                  ? "Not checked."
                  : result.status === "OPERATIONAL"
                    ? "Not read: the link works but isn't an HTML page."
                    : "Not read: the page didn't load."}
              </td>
            )}
            <td className="col-action">
              <DetailsButton result={result} onOpen={onOpen} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default ScanResults;

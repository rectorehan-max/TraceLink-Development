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

import { downloadJobExport, getJobResults } from "../services/api";

const STATUS_OPTIONS = [
  "OPERATIONAL",
  "BROKEN",
  "RESTRICTED",
  "CLIENT_ERROR",
  "SERVER_ERROR",
  "TIMEOUT",
  "NETWORK_ERROR",
  "TOO_MANY_REDIRECTS",
  "INVALID",
  "DUPLICATE",
  "PENDING",
];

const FINDING_OPTIONS = [
  { value: "MISSING_TITLE", label: "Missing title" },
  { value: "MISSING_META_DESCRIPTION", label: "Missing meta description" },
  { value: "MISSING_H1", label: "Missing H1" },
  { value: "MULTIPLE_H1", label: "Multiple H1" },
  { value: "INSUFFICIENT_CONTENT", label: "Insufficient content" },
  { value: "ANALYSIS_FAILED", label: "Analysis failed" },
];

const FINDING_LABELS = Object.fromEntries(
  FINDING_OPTIONS.map((option) => [option.value, option.label])
);

function ScanResults({ jobId, onJobChange }) {
  const [job, setJob] = useState(null);
  const [error, setError] = useState(null);
  const [reloadCount, setReloadCount] = useState(0);

  const [statusFilter, setStatusFilter] = useState("");
  const [findingFilter, setFindingFilter] = useState("");
  const [view, setView] = useState("technical");
  const [searchInput, setSearchInput] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [view, setView] = useState("links");
  const [openResult, setOpenResult] = useState(null);

  const [exportingFormat, setExportingFormat] = useState("");
  const [exportError, setExportError] = useState("");
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState("");

  useEffect(() => {
    const timeoutId = setTimeout(() => setSearchTerm(searchInput.trim()), 300);
    return () => clearTimeout(timeoutId);
  }, [searchInput]);

  const activeFilters = {
    status: statusFilter,
    finding: findingFilter,
    q: searchTerm,
  };
  const hasActiveFilters = Boolean(
    statusFilter || findingFilter || searchTerm
  );

  useEffect(() => {
    if (!jobId) return undefined;

    let cancelled = false;
    let timeoutId;

    async function load() {
      try {
        const data = await getJobResults(jobId, {
          status: statusFilter,
          finding: findingFilter,
          q: searchTerm,
        });

        if (cancelled) {
          return;
        }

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
  }, [jobId, statusFilter, findingFilter, searchTerm]);

  function clearFilters() {
    setStatusFilter("");
    setFindingFilter("");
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

  function handleClearFilters() {
    setStatusFilter("");
    setFindingFilter("");
    setSearchInput("");
    setSearchTerm("");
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
            </p>
          </div>
          <div className="job-actions">
            <span className={`pill tone-${jobState.tone}`}>
              {isRunning && <LoaderCircle size={14} className="spin" aria-hidden="true" />}
              {jobState.label}
            </span>
            {job.status === "FAILED" && (
              <button type="button" className="button button-primary button-small" disabled={retrying} onClick={handleRetryJob}>
                <RotateCcw size={14} aria-hidden="true" />
                {retrying ? "Retrying…" : "Retry scan"}
              </button>
            )}
          </div>
        </div>

        {job.status === "FAILED" && (
          <p className="banner banner-error job-banner" role="status">
            This scan stopped before finishing. Retrying starts a new job for the same file; these results stay as they are.
            {retryError && <span> {retryError}</span>}
          </p>
        )}
        {job.status === "COMPLETED" && needsWork > 0 && (
          <p className="job-note muted">
            The scan finished. {needsWork === 1 ? "1 URL needs" : `${needsWork} URLs need`} attention; that's a result, not a failure.
          </p>
        )}

        <div className="progress">
          <div className="progress-meta">
            <span>
              <strong>{checked}</strong> of {toCheck} URLs checked
            </span>
            <span>{percent}%</span>
          </div>
          <div
            className={`progress-track tone-${jobState.tone}`}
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
            <span className="stat-value">{totalRows}</span>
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
            <span className="stat-value">{summary.analyzedCount ?? 0}</span>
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
        </section>
      )}

      {job && (
        <>
          <section className="stats-grid">
            <div className="metric-card">
              <div className="metric-top">
                <span>Total URLs</span>

                <span className="metric-icon cyan">
                  <Link2 size={16} />
                </span>
              </div>

              <div className="metric-value">
                {summary?.totalRows ?? 0}
              </div>

              <div className="metric-detail">
                Rows in the uploaded file
              </div>
            </div>

            <div className="metric-card">
              <div className="metric-top">
                <span>Operational</span>

                <span className="metric-icon green">
                  <CheckCircle2 size={16} />
                </span>
              </div>

              <div className="metric-value">
                {operationalCount}
              </div>

              <div className="metric-detail">
                Successfully validated
              </div>
            </div>

            <div className="metric-card">
              <div className="metric-top">
                <span>Issues</span>

                <span className="metric-icon coral">
                  <AlertTriangle size={16} />
                </span>
              </div>

              <div className="metric-value">
                {issueCount}
              </div>

              <div className="metric-detail">
                Non-operational results
              </div>
            </div>

            <div className="metric-card">
              <div className="metric-top">
                <span>Status</span>

                <span className="metric-icon amber">
                  <Clock size={16} />
                </span>
              </div>

              <div className="metric-value">
                {job.status ?? "UNKNOWN"}
              </div>

              <div className="metric-detail">
                Current scan status
              </div>
            </div>
          </section>

          <section className="panel full-panel">
            <div className="panel-heading">
              <div>
                <span className="section-kicker">
                  SCAN INFORMATION
                </span>

                <h2>Batch Details</h2>

                <p className="panel-subtitle">
                  Information associated with this scan job.
                </p>
              </div>
            </div>

            <div className="scan-information">
              <div>
                <span>Job ID: </span>
                <strong>{job.jobId ?? "—"}</strong>
              </div>

              <div>
                <span>Batch ID: </span>
                <strong>{job.batchId ?? "—"}</strong>
              </div>

              <div>
                <span>File: </span>
                <strong>{job.fileName ?? "—"}</strong>
              </div>

              <div>
                <span>Scanned: </span>
                <strong>
                  {summary?.scannedCount ?? 0} / {job.totalUrls ?? 0}
                </strong>
              </div>

              <div>
                <span>Pages analyzed: </span>
                <strong>{summary?.analyzedCount ?? 0}</strong>
              </div>

              <div>
                <span>Not scanned: </span>
                <strong>
                  {summary?.invalidCount ?? 0} invalid,{" "}
                  {summary?.duplicateCount ?? 0} duplicate
                </strong>
              </div>
            </div>
          </section>

          <section className="panel full-panel results-panel">
            <div className="panel-heading scan-table-heading">
              <div>
                <span className="section-kicker">
                  URL RESULTS
                </span>

                <h2>URL Results</h2>

                <p className="panel-subtitle">
                  Every row of the uploaded file, including invalid
                  and duplicate entries that were not scanned.
                  Webpage analysis exists only for pages that were
                  retrieved.
                </p>
              </div>

              {job.status === "PROCESSING" && (
                <div className="scan-status">
                  <RefreshCw size={16} />
                  Processing
                </div>
              )}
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
              </select>

              <select
                value={findingFilter}
                onChange={(event) =>
                  setFindingFilter(event.target.value)
                }
              >
                <option value="">All findings</option>

                {FINDING_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label} (
                    {summary?.findings?.[option.value] ?? 0})
                  </option>
                ))}
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  className="button button-quiet"
                  onClick={handleClearFilters}
                >
                  Clear filters
                </button>
              )}

              <div className="results-toolbar-actions">
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={Boolean(exportingFormat)}
                  onClick={() => handleExport("csv")}
                >
                  <Download size={16} />
                  {exportingFormat === "csv"
                    ? "Exporting..."
                    : "Export CSV"}
                </button>

                <button
                  type="button"
                  className="button button-secondary"
                  disabled={Boolean(exportingFormat)}
                  onClick={() => handleExport("xlsx")}
                >
                  <Download size={16} />
                  {exportingFormat === "xlsx"
                    ? "Exporting..."
                    : "Export XLSX"}
                </button>
              </div>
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

            <div className="results-tabs">
              <button
                type="button"
                className={view === "technical" ? "active" : ""}
                onClick={() => setView("technical")}
              >
                Technical results
              </button>

              <button
                type="button"
                className={view === "page" ? "active" : ""}
                onClick={() => setView("page")}
              >
                Page analysis
              </button>
            </div>

            {results.length === 0 ? (
              <div className="empty-state">
                <Clock size={28} />

                <h3>
                  {hasActiveFilters
                    ? "No matching results"
                    : "No results available yet"}
                </h3>

                <p>
                  {hasActiveFilters
                    ? "Try a different search, status or finding filter."
                    : "Results will appear as URLs are processed."}
                </p>
              </div>
            ) : view === "page" ? (
              <div className="table-scroll">
                <table className="results-table">
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Original URL</th>
                      <th>Title</th>
                      <th>Meta description</th>
                      <th>H1</th>
                      <th>Links</th>
                      <th>Forms</th>
                      <th>Findings</th>
                    </tr>
                  </thead>

                  <tbody>
                    {results.map((result) => (
                      <tr key={result.urlId}>
                        <td>{result.rowNumber}</td>

                        <td>
                          <div className="url-cell">
                            <span>{result.originalUrl}</span>
                          </div>
                        </td>

                        {result.analysisStatus ? (
                          <>
                            <td>{result.pageTitle ?? "—"}</td>

                            <td className="meta-cell">
                              {result.metaDescription ?? "—"}
                            </td>

                            <td>{result.h1Count ?? "—"}</td>
                            <td>{result.linkCount ?? "—"}</td>
                            <td>{result.formCount ?? "—"}</td>

                            <td>
                              {result.findings.length === 0 ? (
                                <span className="finding-ok">
                                  No issues found
                                </span>
                              ) : (
                                result.findings.map((finding) => (
                                  <span
                                    key={finding}
                                    className="finding-tag"
                                  >
                                    {FINDING_LABELS[finding] ?? finding}
                                  </span>
                                ))
                              )}
                            </td>
                          </>
                        ) : (
                          <td colSpan={6} className="not-analyzed">
                            {result.status === "OPERATIONAL"
                              ? "Not analyzed (the page is not HTML)"
                              : "Not analyzed (page was not retrieved)"}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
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
          <th scope="col">Route</th>
          <th scope="col" className="col-num">Time</th>
          <th scope="col">Note</th>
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
                <StatusBadge status={result.status} />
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

import { useEffect, useId, useState } from "react";

import { CircleAlert, Download, FileText, LoaderCircle, Plus } from "lucide-react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { JobStatusPill } from "./ScanHistory";
import { downloadJobExport, getJobResults, listJobs } from "../services/api";
import { FINDING_OPTIONS, STATUS_ORDER, statusMeta } from "../lib/status";

// Reports follow the export branch of the activity diagram "Review Scan
// Results and Reports" (UC-02 in the diagrams, UC-05 in the paper text):
//   select a batch -> select export scope and format -> the system generates
//   the report file from the authorized results -> download, or an export
//   error message.
// Not implemented because the backend has no support for them yet:
// recording the export action, and filtering by AI classification.

const EXPORTABLE = new Set(["COMPLETED", "FAILED"]); // finished, or partially completed
const PAGE_SIZE = 20;
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function Reports({ onNewScan, onOpenJob }) {
  const [jobs, setJobs] = useState(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [error, setError] = useState(null);
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    listJobs({ page, pageSize: PAGE_SIZE })
      .then((data) => {
        if (cancelled) return;
        setJobs(data.jobs);
        setTotal(data.total);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err);
      });
    return () => {
      cancelled = true;
    };
  }, [page]);

  const selected = jobs?.find((job) => job.jobId === selectedId) ?? null;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="page">
      <PageHeader title="Reports">
        Generate a CSV or XLSX report from a finished scan. Choose the scan, decide which rows to include,
        and pick a format.
      </PageHeader>

      <div className="split">
        <section className="panel" aria-labelledby="report-scan-heading">
          <div className="panel-head">
            <div>
              <h2 id="report-scan-heading">1. Choose a scan</h2>
              <p>Finished scans can be exported. Scans still running can be exported once they finish.</p>
            </div>
          </div>

          {error ? (
            <div className="panel-body">
              <EmptyState icon={CircleAlert} tone="error" title="Your scans couldn't be loaded">
                {error.message}
              </EmptyState>
            </div>
          ) : !jobs ? (
            <div className="panel-body">
              <EmptyState icon={LoaderCircle} tone="loading" title="Loading scans" />
            </div>
          ) : jobs.length === 0 ? (
            <div className="panel-body">
              <EmptyState
                icon={FileText}
                title="No scans to report on yet"
                action={
                  <button type="button" className="button button-primary" onClick={onNewScan}>
                    <Plus size={16} aria-hidden="true" />
                    New scan
                  </button>
                }
              >
                Reports are generated from scan results. Run a scan first.
              </EmptyState>
            </div>
          ) : (
            <>
              <fieldset className="report-scans">
                <legend className="sr-only">Scan to report on</legend>
                {jobs.map((job) => {
                  const exportable = EXPORTABLE.has(job.status);
                  const isSelected = selectedId === job.jobId;
                  return (
                    <label
                      key={job.jobId}
                      className={`report-scan${isSelected ? " is-selected" : ""}${exportable ? "" : " is-disabled"}`}
                    >
                      <input
                        type="radio"
                        name="report-scan"
                        disabled={!exportable}
                        checked={isSelected}
                        onChange={() => setSelectedId(job.jobId)}
                      />
                      <span className="report-scan-main">
                        <strong>{job.fileName}</strong>
                        <small>
                          Job {job.jobId}, {job.completedUrls} of {job.totalUrls} URLs checked,{" "}
                          {dateTime.format(new Date(job.createdAt))}
                        </small>
                      </span>
                      <JobStatusPill status={job.status} />
                    </label>
                  );
                })}
              </fieldset>
              {total > PAGE_SIZE && (
                <nav className="pager" aria-label="Pages">
                  <button type="button" className="button button-ghost button-small" disabled={page === 1} onClick={() => setPage(page - 1)}>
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
                  </button>
                </nav>
              )}
            </>
          )}
        </section>

        <ReportBuilder key={selected?.jobId ?? "none"} job={selected} onOpenJob={onOpenJob} />
      </div>
    </div>
  );
}

function ReportBuilder({ job, onOpenJob }) {
  const statusId = useId();
  const findingId = useId();
  const searchId = useId();

  const [scope, setScope] = useState("all");
  const [status, setStatus] = useState("");
  const [finding, setFinding] = useState("");
  const [search, setSearch] = useState("");
  const [format, setFormat] = useState("xlsx");
  const [preview, setPreview] = useState(null); // { included, total, summary }
  const [previewError, setPreviewError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const filters = scope === "filtered" ? { status, finding, q: search.trim() } : {};
  const filterKey = JSON.stringify(filters);

  // Show how many rows the report will contain before it is generated.
  useEffect(() => {
    if (!job) return undefined;
    let cancelled = false;
    const timeoutId = setTimeout(() => {
      getJobResults(job.jobId, JSON.parse(filterKey))
        .then((data) => {
          if (cancelled) return;
          setPreview({ included: data.results.length, total: data.summary.totalRows, summary: data.summary });
          setPreviewError("");
        })
        .catch((err) => {
          if (!cancelled) setPreviewError(err.message);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [job, filterKey]);

  if (!job) {
    return (
      <aside className="panel split-side" aria-label="Report options">
        <div className="panel-body">
          <EmptyState icon={FileText} title="Choose a scan to start">
            Then pick which rows to include and the file format.
          </EmptyState>
        </div>
      </aside>
    );
  }

  async function handleGenerate() {
    setBusy(true);
    setMessage(null);
    try {
      await downloadJobExport(job.jobId, format, filters);
      setMessage({ tone: "ok", text: `Report downloaded as tracelink-job-${job.jobId}.${format}.` });
    } catch (err) {
      setMessage({ tone: "error", text: `The report couldn't be generated: ${err.message}` });
    } finally {
      setBusy(false);
    }
  }

  const summary = preview?.summary;
  const nothingToExport = preview && preview.included === 0;

  return (
    <aside className="panel split-side" aria-labelledby="report-options-heading">
      <div className="panel-head">
        <div>
          <h2 id="report-options-heading">2. Report options</h2>
          <p className="report-for">
            For <strong>{job.fileName}</strong> (job {job.jobId}).{" "}
            <button type="button" className="link-button" onClick={() => onOpenJob(job.jobId)}>
              Open results
            </button>
          </p>
        </div>
      </div>

      <div className="panel-body form-stack">
        <fieldset className="option-group">
          <legend>Rows to include</legend>
          <label className={`choice${scope === "all" ? " is-selected" : ""}`}>
            <input type="radio" name="scope" checked={scope === "all"} onChange={() => setScope("all")} />
            <span className="choice-text">
              <strong>All rows</strong>
              <small>Every row of the uploaded file</small>
            </span>
          </label>
          <label className={`choice${scope === "filtered" ? " is-selected" : ""}`}>
            <input type="radio" name="scope" checked={scope === "filtered"} onChange={() => setScope("filtered")} />
            <span className="choice-text">
              <strong>Only matching rows</strong>
              <small>Filter by status, page finding or URL</small>
            </span>
          </label>
        </fieldset>

        {scope === "filtered" && (
          <div className="report-filters">
            <div className="field">
              <label htmlFor={statusId}>Status</label>
              <select id={statusId} value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="">Any status</option>
                {STATUS_ORDER.map((value) => (
                  <option key={value} value={value}>
                    {statusMeta(value).label}
                    {summary ? ` (${summary.byStatus?.[value] ?? 0})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor={findingId}>Page finding</label>
              <select id={findingId} value={finding} onChange={(event) => setFinding(event.target.value)}>
                <option value="">Any finding</option>
                {FINDING_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                    {summary ? ` (${summary.findings?.[option.value] ?? 0})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor={searchId}>URL or page title contains</label>
              <input id={searchId} type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
          </div>
        )}

        <fieldset className="option-group">
          <legend>Format</legend>
          <div className="segmented">
            <label className={format === "xlsx" ? "is-selected" : ""}>
              <input type="radio" name="format" checked={format === "xlsx"} onChange={() => setFormat("xlsx")} />
              XLSX
            </label>
            <label className={format === "csv" ? "is-selected" : ""}>
              <input type="radio" name="format" checked={format === "csv"} onChange={() => setFormat("csv")} />
              CSV
            </label>
          </div>
          <p className="field-hint">
            {format === "xlsx"
              ? "Excel workbook with a Summary sheet and a Results sheet."
              : "Plain comma-separated file that opens in any spreadsheet app."}
          </p>
        </fieldset>

        <p className="report-count" aria-live="polite">
          {previewError
            ? `Row count unavailable: ${previewError}`
            : preview
              ? `${preview.included} of ${preview.total} rows will be included.`
              : "Counting rows…"}
        </p>

        {message && (
          <p className={`banner banner-${message.tone}`} role={message.tone === "error" ? "alert" : "status"}>
            {message.text}
          </p>
        )}

        <div>
          <button type="button" className="button button-primary button-large" disabled={busy || nothingToExport} onClick={handleGenerate}>
            <Download size={16} aria-hidden="true" />
            {busy ? "Generating report…" : "Generate report"}
          </button>
          {nothingToExport && <p className="field-hint">No rows match these filters. Change the filters to generate a report.</p>}
        </div>
      </div>
    </aside>
  );
}

export default Reports;

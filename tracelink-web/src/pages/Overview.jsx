import { useEffect, useState } from "react";

import { CircleAlert, Plus } from "lucide-react";

import EmptyState from "../components/EmptyState";
import JobLookup from "../components/JobLookup";
import LinkHealth from "../components/LinkHealth";
import PageHeader from "../components/PageHeader";
import { listJobs } from "../services/api";
import { JobProgress, JobStatusPill } from "./ScanHistory";

const STEPS = [
  {
    title: "Upload a spreadsheet",
    body: "A CSV or XLSX file with one URL per row. Add a target keyword if you want the content evaluated.",
  },
  {
    title: "TraceLink checks every link",
    body: "Each URL is requested, redirects are followed, and pages that load are read for titles, headings and content.",
  },
  {
    title: "Review and export",
    body: "Open any row for full details, confirm or override it, and export what needs fixing.",
  },
];

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function Overview({ account, activeWorkspace, onNewScan, onOpenJob, onViewHistory }) {
  const firstName = account?.fullName?.split(/\s+/)[0];
  const [recent, setRecent] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    listJobs({ page: 1, pageSize: 6 })
      .then((data) => {
        if (!cancelled) setRecent(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const hasScans = recent?.jobs.length > 0;

  return (
    <div className="page">
      <PageHeader title={firstName ? `Hello, ${firstName}` : "Overview"}>
        Check which links in a spreadsheet still work, then review and export the ones that need fixing.
      </PageHeader>

      <LinkHealth onOpenJob={onOpenJob} />

      <div className="overview-grid">
        <section className="panel" aria-labelledby="recent-heading">
          <div className="panel-head">
            <div>
              <h2 id="recent-heading">{hasScans || !recent ? "Recent scans" : "Get started"}</h2>
              <p>
                {hasScans
                  ? `${recent.total} scan${recent.total === 1 ? "" : "s"} in total, including shared workspace scans.`
                  : recent
                    ? "Your first scan takes three steps."
                    : "Loading…"}
              </p>
            </div>
            {hasScans && (
              <button type="button" className="button button-ghost button-small" onClick={onViewHistory}>
                View all
              </button>
            )}
          </div>

          {error ? (
            <div className="panel-body">
              <EmptyState icon={CircleAlert} tone="error" title="Recent scans couldn't be loaded">
                {error.message}
              </EmptyState>
            </div>
          ) : hasScans ? (
            <div className="table-scroll table-flush">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">File</th>
                    <th scope="col">Status</th>
                    <th scope="col">Checked</th>
                    <th scope="col">Started</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.jobs.map((job) => (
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
                      <td className="col-time">{dateFormat.format(new Date(job.createdAt))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : recent ? (
            <>
              <ol className="steps">
                {STEPS.map((step) => (
                  <li key={step.title}>
                    <h3>{step.title}</h3>
                    <p>{step.body}</p>
                  </li>
                ))}
              </ol>
              <div className="panel-foot">
                <button type="button" className="button button-primary" onClick={onNewScan}>
                  <Plus size={16} aria-hidden="true" />
                  Start your first scan
                </button>
              </div>
            </>
          ) : null}
        </section>

        <aside className="overview-side">
          <section className="panel" aria-labelledby="lookup-heading">
            <div className="panel-head">
              <div>
                <h2 id="lookup-heading">Open a scan</h2>
                <p>Jump straight to a job number, including scans a teammate shared.</p>
              </div>
            </div>
            <div className="panel-body">
              <JobLookup onOpenJob={onOpenJob} />
            </div>
          </section>

          <section className="panel" aria-labelledby="scope-heading">
            <div className="panel-head">
              <div>
                <h2 id="scope-heading">New scans are saved to</h2>
              </div>
            </div>
            <div className="panel-body">
              <p className="scope-summary">
                <strong>{activeWorkspace ? activeWorkspace.name : "Personal"}</strong>
                <span>
                  {activeWorkspace
                    ? "Everyone in this workspace can open and export them."
                    : "Only you can open them. Switch workspace in the sidebar to share."}
                </span>
              </p>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

export default Overview;

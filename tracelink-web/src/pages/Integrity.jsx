import { useState } from "react";

import { CircleAlert, CircleCheck, DatabaseZap, LoaderCircle, TriangleAlert } from "lucide-react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { runIntegrityCheck } from "../services/api";

// SRS FR-8.6 (UC-07 Verify Stored Data Integrity): read-only checks on the
// stored data. Nothing is changed or deleted, so any problem stays in place as
// evidence; each run is also recorded in the system log.
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium" });

function Integrity() {
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);
  const [running, setRunning] = useState(false);

  async function run() {
    setRunning(true);
    setError(null);
    try {
      setReport(await runIntegrityCheck());
    } catch (err) {
      setError(err);
    } finally {
      setRunning(false);
    }
  }

  const failed = report?.results.filter((result) => result.status !== "PASS") ?? [];

  return (
    <div className="page">
      <PageHeader
        title="Data integrity"
        actions={
          <button type="button" className="button button-primary" onClick={run} disabled={running}>
            <DatabaseZap size={16} aria-hidden="true" className={running ? "spin" : undefined} />
            {running ? "Checking…" : report ? "Run again" : "Run checks"}
          </button>
        }
      >
        Checks that the stored scans, workspaces, reviews and sessions still follow the rules the rest of TraceLink relies on.
        Read-only: nothing is changed.
      </PageHeader>

      {error ? (
        <EmptyState icon={CircleAlert} tone="error" title="The checks couldn't run">
          {error.status === 403 ? "This screen is for system administrators." : error.message}
        </EmptyState>
      ) : running && !report ? (
        <EmptyState icon={LoaderCircle} tone="loading" title="Running checks" />
      ) : !report ? (
        <EmptyState icon={DatabaseZap} title="No checks run yet">
          Run the checks to see whether the stored data is consistent.
        </EmptyState>
      ) : (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>{failed.length ? `${failed.length} of ${report.results.length} checks need attention` : `All ${report.results.length} checks passed`}</h2>
              <p className="muted">
                Checked {dateTime.format(new Date(report.checkedAt))} in {report.durationMs} ms.
              </p>
            </div>
          </div>
          <ul className="integrity-list">
            {report.results.map((result) => (
              <li key={result.id} className={`integrity-item is-${result.status.toLowerCase()}`}>
                {result.status === "PASS" ? (
                  <CircleCheck size={18} aria-hidden="true" className="text-ok" />
                ) : (
                  <TriangleAlert size={18} aria-hidden="true" className="text-error" />
                )}
                <div>
                  <strong>{result.label}</strong>
                  <span className="sr-only">{result.status === "PASS" ? " passed" : " needs attention"}</span>
                  <p className="muted">{result.explain}</p>
                  {result.status === "FAIL" && (
                    <p className="integrity-evidence">
                      Records to look at: {result.sampleIds.join(", ")}
                      {result.more ? " and more" : ""}
                    </p>
                  )}
                  {result.status === "ERROR" && <p className="field-error">The check couldn't run: {result.error}</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export default Integrity;

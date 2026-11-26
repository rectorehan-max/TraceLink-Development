import { useCallback, useEffect, useState } from "react";

import { CircleAlert, ClipboardCheck, LoaderCircle } from "lucide-react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import ResultDrawer from "../components/ResultDrawer";
import { listMyAssignments } from "../services/api";

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

// "Assigned to me": results a workspace owner or admin asked this account to review.
function ManualReview({ workspaces, onOpenJob }) {
  const [assignments, setAssignments] = useState(null);
  const [error, setError] = useState(null);
  const [openResult, setOpenResult] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    listMyAssignments()
      .then((list) => {
        if (cancelled) return;
        setAssignments(list);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err);
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const closeDrawer = useCallback(() => setOpenResult(null), []);
  const workspaceName = (id) => workspaces.find((workspace) => workspace.id === id)?.name ?? `Workspace ${id}`;

  return (
    <div className="page">
      <PageHeader title="Assigned to me">
        Results a workspace owner or admin asked you to review. Open one to confirm it or override its status.
      </PageHeader>

      <section className="panel">
        {error ? (
          <div className="panel-body">
            <EmptyState icon={CircleAlert} tone="error" title="Assignments couldn't be loaded">
              {error.message}
            </EmptyState>
          </div>
        ) : !assignments ? (
          <div className="panel-body">
            <EmptyState icon={LoaderCircle} tone="loading" title="Loading assignments" />
          </div>
        ) : assignments.length === 0 ? (
          <div className="panel-body">
            <EmptyState icon={ClipboardCheck} title="Nothing assigned to you">
              When someone assigns you a result in a shared workspace, it appears here.
            </EmptyState>
          </div>
        ) : (
          <div className="table-scroll table-flush">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Result</th>
                  <th scope="col">Workspace</th>
                  <th scope="col">Assigned by</th>
                  <th scope="col">Assigned</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {assignments.map((assignment) => (
                  <tr key={assignment.id}>
                    <td>
                      <span className="stacked">
                        <strong>Result {assignment.scanResultId}</strong>
                        <button type="button" className="link-button small-link" onClick={() => onOpenJob(assignment.scanJobId)}>
                          Job {assignment.scanJobId}
                        </button>
                      </span>
                    </td>
                    <td>{workspaceName(assignment.workspaceId)}</td>
                    <td className="muted">Account {assignment.assignedById}</td>
                    <td className="col-time">{dateTime.format(new Date(assignment.assignedAt))}</td>
                    <td className="col-action">
                      <button
                        type="button"
                        className="button button-primary button-small"
                        onClick={() => setOpenResult(assignment.scanResultId)}
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {openResult && (
        <ResultDrawer
          key={openResult}
          resultId={openResult}
          workspaces={workspaces}
          onClose={closeDrawer}
          onChanged={() => setReload((count) => count + 1)}
        />
      )}
    </div>
  );
}

export default ManualReview;

import { useCallback, useEffect, useState } from "react";

import { CircleAlert, ClipboardCheck, LoaderCircle, PartyPopper } from "lucide-react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import ResultDrawer from "../components/ResultDrawer";
import StatusBadge from "../components/StatusBadge";
import { getResult, listMyAssignments } from "../services/api";

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

// An assignment counts as done once this account has reviewed the result since
// it was assigned. The API doesn't track completion yet (TL-GAP-03), so this
// reads each result's review history instead.
function myReviewSince(details, accountId, assignedAt) {
  return (details?.manualReviews ?? []).find(
    (review) => review.reviewerId === accountId && new Date(review.createdAt) >= new Date(assignedAt)
  );
}

// "Assigned to me": results a workspace owner or admin asked this account to review.
function ManualReview({ account, workspaces, onOpenJob }) {
  const [state, setState] = useState({ assignments: null, details: {}, error: null });
  const [tab, setTab] = useState("open");
  const [openResult, setOpenResult] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const assignments = await listMyAssignments();
        const entries = await Promise.all(
          assignments.map((assignment) =>
            getResult(assignment.scanResultId)
              .then((details) => [assignment.scanResultId, details])
              .catch(() => [assignment.scanResultId, null])
          )
        );
        if (!cancelled) setState({ assignments, details: Object.fromEntries(entries), error: null });
      } catch (err) {
        if (!cancelled) setState((current) => ({ ...current, error: err }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const closeDrawer = useCallback(() => setOpenResult(null), []);
  const workspaceName = (id) => workspaces.find((workspace) => workspace.id === id)?.name ?? `Workspace ${id}`;

  const { assignments, details, error } = state;
  const rows = (assignments ?? []).map((assignment) => {
    const info = details[assignment.scanResultId];
    return { assignment, info, review: myReviewSince(info, account.id, assignment.assignedAt) };
  });
  const open = rows.filter((row) => !row.review);
  const done = rows.filter((row) => row.review);
  const shown = tab === "open" ? open : done;

  return (
    <div className="page">
      <PageHeader title="Assigned to me">
        Results a workspace owner or admin asked you to review. Open one to confirm it or override its status; it moves to
        Done once you've reviewed it.
      </PageHeader>

      {assignments && assignments.length > 0 && (
        <dl className="stats stats-inline" aria-label="Your assignments">
          <div>
            <dt>To review</dt>
            <dd className={open.length ? "text-warn" : undefined}>{open.length}</dd>
          </div>
          <div>
            <dt>Done</dt>
            <dd className="text-ok">{done.length}</dd>
          </div>
        </dl>
      )}

      <section className="panel">
        {assignments && assignments.length > 0 && (
          <div className="tabs" role="tablist" aria-label="Assignments">
            <button type="button" role="tab" aria-selected={tab === "open"} className={tab === "open" ? "is-active" : undefined} onClick={() => setTab("open")}>
              To review ({open.length})
            </button>
            <button type="button" role="tab" aria-selected={tab === "done"} className={tab === "done" ? "is-active" : undefined} onClick={() => setTab("done")}>
              Done ({done.length})
            </button>
          </div>
        )}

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
              When a workspace owner or admin assigns you a result to review, it appears here.
            </EmptyState>
          </div>
        ) : shown.length === 0 ? (
          <div className="panel-body">
            {tab === "open" ? (
              <EmptyState icon={PartyPopper} title="You're all caught up">
                Every result assigned to you has been reviewed. They're listed under Done.
              </EmptyState>
            ) : (
              <EmptyState icon={ClipboardCheck} title="Nothing reviewed yet">
                Results you review move here.
              </EmptyState>
            )}
          </div>
        ) : (
          <div className="table-scroll table-flush">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">URL</th>
                  <th scope="col">Status</th>
                  <th scope="col">Workspace</th>
                  <th scope="col">{tab === "open" ? "Assigned" : "You reviewed"}</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map(({ assignment, info, review }) => (
                  <tr key={assignment.id}>
                    <td className="assignment-url">
                      <span className="stacked">
                        <strong className="url">{info?.technicalResult?.url?.originalUrl ?? `Result ${assignment.scanResultId}`}</strong>
                        <small>
                          Row {info?.technicalResult?.url?.sourceRowNumber ?? "?"} in{" "}
                          <button type="button" className="link-button small-link" onClick={() => onOpenJob(assignment.scanJobId)}>
                            job {assignment.scanJobId}
                          </button>
                          , assigned by account {assignment.assignedById}
                        </small>
                      </span>
                    </td>
                    <td>{info ? <StatusBadge status={info.effectiveStatus} /> : <span className="muted">—</span>}</td>
                    <td>{workspaceName(assignment.workspaceId)}</td>
                    <td className="col-time">
                      {review ? (
                        <span className="stacked">
                          <span>{dateTime.format(new Date(review.createdAt))}</span>
                          <small>{review.decision === "OVERRIDDEN" ? "Overridden" : "Confirmed"}</small>
                        </span>
                      ) : (
                        dateTime.format(new Date(assignment.assignedAt))
                      )}
                    </td>
                    <td className="col-action">
                      <button
                        type="button"
                        className={`button button-small ${review ? "button-secondary" : "button-primary"}`}
                        onClick={() => setOpenResult(assignment.scanResultId)}
                      >
                        {review ? "View" : "Review"}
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

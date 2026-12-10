import { useCallback, useEffect, useState } from "react";

import { CircleAlert, ClipboardCheck, LoaderCircle, PartyPopper } from "lucide-react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import ResultDrawer from "../components/ResultDrawer";
import StatusBadge from "../components/StatusBadge";
import { getResult, listMyAssignments } from "../services/api";

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

// D-09: the API records completion on the assignment itself (status,
// resolvedAt, completedReviewId), so the lists read that directly.
const CANCEL_REASONS = {
  CANCELLED_BY_MANAGER: "Withdrawn by a workspace owner or admin",
  REASSIGNED: "Reassigned to someone else",
  MEMBER_REMOVED: "You left or were removed from the workspace",
  ASSIGNEE_INELIGIBLE: "You can no longer review in this workspace",
  LEGACY_INELIGIBLE: "No longer eligible to review",
  // Post-D10: owners don't review in their own workspace.
  ASSIGNEE_BECAME_OWNER: "You became this workspace's owner, so it went back to be reassigned",
};

const TABS = [
  { key: "OPEN", label: "To review" },
  { key: "COMPLETED", label: "Done" },
  { key: "CANCELLED", label: "Cancelled" },
];

function completedReview(details, assignment) {
  return (details?.manualReviews ?? []).find((review) => review.id === assignment.completedReviewId) ?? null;
}

// "Assigned to me": results a workspace owner or admin asked this account to review.
function ManualReview({ workspaces, onOpenJob }) {
  const [state, setState] = useState({ assignments: null, details: {}, error: null });
  const [tab, setTab] = useState("OPEN");
  const [openResult, setOpenResult] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const assignments = await listMyAssignments("ALL");
        // Details only for rows that show them (open and done), not cancelled ones.
        const needed = assignments.filter((assignment) => assignment.status !== "CANCELLED");
        const entries = await Promise.all(
          needed.map((assignment) =>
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
    return { assignment, info, review: completedReview(info, assignment) };
  });
  const byTab = Object.fromEntries(TABS.map(({ key }) => [key, rows.filter((row) => row.assignment.status === key)]));
  const shown = byTab[tab] ?? [];
  const paused = byTab.OPEN.filter((row) => row.assignment.reviewPaused).length;

  return (
    <div className="page">
      <PageHeader title="Assigned to me">
        Links a workspace owner or admin picked for you to double-check, using "Assign for review" on a scan result. Open
        one, then confirm the automated status or override it with a reason. It moves to Done as soon as you submit that
        review, and to Cancelled if they withdraw it or give it to someone else.
      </PageHeader>

      {assignments && assignments.length > 0 && (
        <dl className="stats stats-inline" aria-label="Your assignments">
          <div>
            <dt>To review</dt>
            <dd className={byTab.OPEN.length ? "text-warn" : undefined}>{byTab.OPEN.length}</dd>
          </div>
          <div>
            <dt>Done</dt>
            <dd className="text-ok">{byTab.COMPLETED.length}</dd>
          </div>
          <div>
            <dt>Cancelled</dt>
            <dd>{byTab.CANCELLED.length}</dd>
          </div>
        </dl>
      )}

      {paused > 0 && (
        <p className="banner banner-warn" role="status">
          {paused === 1 ? "1 assignment is" : `${paused} assignments are`} paused: the workspace is archived or its owner turned
          off reviewing for members. You can still open the result, but you can't submit a review until that changes.
        </p>
      )}

      <section className="panel">
        {assignments && assignments.length > 0 && (
          <div className="tabs" role="tablist" aria-label="Assignments">
            {TABS.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={tab === key ? "is-active" : undefined}
                onClick={() => setTab(key)}
              >
                {label} ({byTab[key].length})
              </button>
            ))}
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
            {tab === "OPEN" ? (
              <EmptyState icon={PartyPopper} title="You're all caught up">
                Every result assigned to you has been reviewed. They're listed under Done.
              </EmptyState>
            ) : tab === "COMPLETED" ? (
              <EmptyState icon={ClipboardCheck} title="Nothing reviewed yet">
                Results you review move here.
              </EmptyState>
            ) : (
              <EmptyState icon={ClipboardCheck} title="No cancelled assignments">
                Assignments that are withdrawn or reassigned are listed here.
              </EmptyState>
            )}
          </div>
        ) : (
          <div className="table-scroll table-flush">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">URL</th>
                  <th scope="col">{tab === "CANCELLED" ? "Reason" : "Status"}</th>
                  <th scope="col">Workspace</th>
                  <th scope="col">{tab === "OPEN" ? "Assigned" : tab === "COMPLETED" ? "You reviewed" : "Cancelled"}</th>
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
                        <strong className="url">
                          {info?.technicalResult?.url?.originalUrl ?? assignment.originalUrl ?? `Result ${assignment.scanResultId}`}
                        </strong>
                        <small>
                          {info ? `Row ${info.technicalResult?.url?.sourceRowNumber ?? "?"} in ` : "In "}
                          <button type="button" className="link-button small-link" onClick={() => onOpenJob(assignment.scanJobId)}>
                            job {assignment.scanJobId}
                          </button>
                          , assigned by account {assignment.assignedById}
                        </small>
                      </span>
                    </td>
                    <td>
                      {tab === "CANCELLED" ? (
                        <span className="muted">{CANCEL_REASONS[assignment.cancellationReason] ?? "Cancelled"}</span>
                      ) : info ? (
                        <span className="stacked">
                          <StatusBadge status={info.effectiveStatus} />
                          {assignment.reviewPaused && <small className="text-warn">Paused</small>}
                        </span>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>{workspaceName(assignment.workspaceId)}</td>
                    <td className="col-time">
                      {tab === "COMPLETED" ? (
                        <span className="stacked">
                          <span>{dateTime.format(new Date(review?.createdAt ?? assignment.resolvedAt))}</span>
                          {review && <small>{review.decision === "OVERRIDDEN" ? "Overridden" : "Confirmed"}</small>}
                        </span>
                      ) : tab === "CANCELLED" ? (
                        assignment.resolvedAt ? dateTime.format(new Date(assignment.resolvedAt)) : "—"
                      ) : (
                        dateTime.format(new Date(assignment.assignedAt))
                      )}
                    </td>
                    <td className="col-action">
                      {tab === "CANCELLED" ? null : (
                        <button
                          type="button"
                          className={`button button-small ${tab === "OPEN" && !assignment.reviewPaused ? "button-primary" : "button-secondary"}`}
                          onClick={() => setOpenResult(assignment.scanResultId)}
                        >
                          {tab === "OPEN" && !assignment.reviewPaused ? "Review" : "View"}
                        </button>
                      )}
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
          onOpenJob={onOpenJob}
          onChanged={() => setReload((count) => count + 1)}
        />
      )}
    </div>
  );
}

export default ManualReview;

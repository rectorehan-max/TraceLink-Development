import { useEffect, useId, useRef, useState } from "react";

import { CircleAlert, ExternalLink, LoaderCircle, X } from "lucide-react";

import EmptyState from "./EmptyState";
import StatusBadge from "./StatusBadge";
import {
  assignResult,
  getRevalidationPreview,
  revalidateJob,
  getResult,
  listResultAssignments,
  listWorkspaceMembers,
  submitReview,
  unassignResult,
} from "../services/api";
import { EVALUATION_VALUES, OVERRIDE_STATUSES, WORKSPACE_ROLES, statusMeta } from "../lib/status";

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const formatDate = (value) => (value ? dateTime.format(new Date(value)) : "—");

function Fact({ label, children }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children ?? <span className="muted">—</span>}</dd>
    </div>
  );
}

function EvaluationValue({ value }) {
  if (!value) return <span className="muted">—</span>;
  const [label, tone] = EVALUATION_VALUES[value] ?? [value, "neutral"];
  return <span className={`pill tone-${tone}`}>{label}</span>;
}

// Slide-over panel with everything known about one scanned URL, plus the
// manual review form. Rendered with key={resultId} so each result loads fresh.
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function ResultDrawer({ resultId, workspaces = [], onClose, onChanged, onOpenJob, ownerView = false }) {
  const drawerRef = useRef(null);
  const closeRef = useRef(null);
  const titleId = useId();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [reload, setReload] = useState(0);

  // Modal behaviour: focus moves in, Tab stays inside, Escape closes, and
  // focus returns to whatever opened the drawer.
  useEffect(() => {
    const opener = document.activeElement;
    closeRef.current?.focus();

    function onKey(event) {
      const drawer = drawerRef.current;
      if (!drawer) return;

      if (event.key === "Escape") {
        const field = event.target.closest?.("input, textarea, select");
        if (field && drawer.contains(field)) {
          // First Escape just leaves the field, so a typed note isn't lost.
          field.blur();
          return;
        }
        const draft = drawer.querySelector(".review-form textarea")?.value.trim();
        if (draft && !window.confirm("Discard your unsaved review note?")) return;
        onClose();
        return;
      }

      if (event.key === "Tab") {
        const items = [...drawer.querySelectorAll(FOCUSABLE)];
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !drawer.contains(document.activeElement))) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (opener?.isConnected) opener.focus();
    };
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    getResult(resultId)
      .then((next) => {
        if (cancelled) return;
        setData(next);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err);
      });
    return () => {
      cancelled = true;
    };
  }, [resultId, reload]);

  function refresh() {
    setReload((count) => count + 1);
    onChanged?.();
  }

  const technical = data?.technicalResult;
  const url = technical?.url;

  return (
    <div className="drawer-layer">
      <div className="drawer-scrim" onClick={onClose} aria-hidden="true" />
      <aside ref={drawerRef} className="drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="drawer-head">
          <div className="drawer-title">
            <p className="muted">{url ? `Row ${url.sourceRowNumber}, result ${resultId}` : `Result ${resultId}`}</p>
            <h2 id={titleId} className="url drawer-url" title={url?.originalUrl}>
              {url?.originalUrl ?? "Loading…"}
            </h2>
          </div>
          <button ref={closeRef} type="button" className="icon-button" onClick={onClose} aria-label="Close details">
            <X size={18} />
          </button>
        </header>

        <div className="drawer-body">
          {error ? (
            <EmptyState icon={CircleAlert} tone="error" title="These details couldn't be loaded">
              {error.status === 404 ? "This result isn't available to your account." : error.message}
            </EmptyState>
          ) : !data ? (
            <EmptyState icon={LoaderCircle} tone="loading" title="Loading details" />
          ) : (
            <>
              <section className="drawer-section" aria-label="Status">
                <div className="status-compare">
                  <div>
                    <p className="muted">Automated result</p>
                    <StatusBadge status={technical.technicalStatus} />
                  </div>
                  <div>
                    <p className="muted">Effective status</p>
                    <StatusBadge status={data.effectiveStatus} />
                    {data.effectiveStatus !== technical.technicalStatus && (
                      <p className="field-hint">Changed by a manual review. The automated result is kept.</p>
                    )}
                  </div>
                </div>
              </section>

              <section className="drawer-section">
                <h3>Link check</h3>
                <dl className="facts">
                  <Fact label="HTTP status">
                    {technical.httpStatusCode != null && <span className="code">{technical.httpStatusCode}</span>}
                  </Fact>
                  <Fact label="Redirects">{technical.redirectCount}</Fact>
                  <Fact label="Response time">
                    {technical.responseTimeMs != null ? `${technical.responseTimeMs} ms` : null}
                  </Fact>
                  <Fact label="Content type">{technical.contentType}</Fact>
                  <Fact label="Checked">{formatDate(technical.checkedAt)}</Fact>
                  <Fact label="Source">
                    {technical.cacheHit ? "Reused from a scan in the last 5 minutes" : "Fetched for this scan"}
                  </Fact>
                  <Fact label="Final URL">
                    {technical.finalUrl && (
                      <a className="url url-link" href={technical.finalUrl} target="_blank" rel="noreferrer">
                        <span>{technical.finalUrl}</span>
                        <ExternalLink size={12} aria-hidden="true" />
                      </a>
                    )}
                  </Fact>
                  {(technical.failureType || technical.failureDetail) && (
                    <Fact label="Problem">
                      {[technical.failureType, technical.failureDetail].filter(Boolean).join(": ")}
                    </Fact>
                  )}
                </dl>
              </section>

              <PageAnalysisSection analysis={data.pageAnalysis} technical={technical} />
              <EvaluationSection evaluation={data.aiEvaluation} hasAnalysis={Boolean(data.pageAnalysis)} />
              {/* Post-D10: the workspace owner monitors and assigns; admins and members review and re-check. */}
              {ownerView ? (
                <section className="drawer-section">
                  <h3>Manual review</h3>
                  <p className="muted">
                    You own this workspace, so reviews are done by its admins and members. Assign this link to one of them
                    below. Past reviews stay listed here.
                  </p>
                  {data.manualReviews.length > 0 && (
                    <p className="muted">
                      {data.manualReviews.length === 1 ? "1 review" : `${data.manualReviews.length} reviews`} so far; the latest
                      decided the status shown above.
                    </p>
                  )}
                </section>
              ) : (
                <ReviewSection resultId={resultId} reviews={data.manualReviews} onSaved={refresh} />
              )}
              <AssignSection resultId={resultId} workspaces={workspaces} />
              {!ownerView && onOpenJob && technical?.checkedAt && (
                <RecheckLinkSection jobId={technical.scanJobId} urlId={technical.urlId} onOpenJob={onOpenJob} />
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}

function PageAnalysisSection({ analysis, technical }) {
  return (
    <section className="drawer-section">
      <h3>Page content</h3>
      {!analysis ? (
        <p className="muted">
          {technical.technicalStatus === "OPERATIONAL"
            ? "Not read: the link works but isn't an HTML page."
            : "Not read: the page didn't load."}
        </p>
      ) : (
        <dl className="facts">
          <Fact label="Analysis">
            {analysis.analysisStatus === "INSUFFICIENT_CONTENT" ? "Too little content to judge" : "Read"}
          </Fact>
          <Fact label="Title">{analysis.title}</Fact>
          <Fact label="Meta description">{analysis.metaDescription}</Fact>
          <Fact label="H1 headings">{analysis.headings?.h1?.length ? analysis.headings.h1.join(", ") : null}</Fact>
          <Fact label="Headings">
            {analysis.headings?.counts
              ? `${analysis.headings.counts.h1 ?? 0} H1, ${analysis.headings.counts.h2 ?? 0} H2`
              : null}
          </Fact>
          <Fact label="Links and forms">
            {analysis.linkCount != null ? `${analysis.linkCount} links, ${analysis.formCount ?? 0} forms` : null}
          </Fact>
          {analysis.textExcerpt && (
            <Fact label="Excerpt">
              <span className="excerpt">{analysis.textExcerpt}</span>
            </Fact>
          )}
        </dl>
      )}
    </section>
  );
}

function EvaluationSection({ evaluation, hasAnalysis }) {
  return (
    <section className="drawer-section">
      <div className="section-title-row">
        <h3>AI evaluation</h3>
        {evaluation?.provider === "mock" && <span className="pill tone-warn">Mock output</span>}
      </div>

      {!evaluation ? (
        <p className="muted">
          Skipped.{" "}
          {hasAnalysis
            ? "The scan had no target keyword, or the page had too little content to evaluate."
            : "Only pages that load as HTML are evaluated."}
        </p>
      ) : evaluation.evaluationStatus === "FAILED" ? (
        <p className="banner banner-error">
          The evaluation failed. The link check and page content above are unaffected.
        </p>
      ) : (
        <>
          <dl className="facts">
            <Fact label="Keyword">{evaluation.targetKeyword}</Fact>
            <Fact label="Relevance"><EvaluationValue value={evaluation.relevance} /></Fact>
            <Fact label="Content quality"><EvaluationValue value={evaluation.quality} /></Fact>
            <Fact label="Keyword alignment"><EvaluationValue value={evaluation.keywordAlignment} /></Fact>
            <Fact label="Spam signals"><EvaluationValue value={evaluation.spamSignals} /></Fact>
            <Fact label="Model">{`${evaluation.provider} / ${evaluation.model}`}</Fact>
          </dl>
          {evaluation.explanation && <p className="drawer-text">{evaluation.explanation}</p>}
          {evaluation.recommendation && (
            <p className="drawer-text">
              <strong>Recommendation: </strong>
              {evaluation.recommendation}
            </p>
          )}
        </>
      )}
    </section>
  );
}

function ReviewSection({ resultId, reviews, onSaved }) {
  const reasonId = useId();
  const statusId = useId();
  const [decision, setDecision] = useState("CONFIRMED");
  const [overrideStatus, setOverrideStatus] = useState("OPERATIONAL");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    if (!reason.trim()) {
      setError("Add a reason so others can see why.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await submitReview(resultId, { decision, reason: reason.trim(), overrideStatus });
      setReason("");
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="drawer-section">
      <h3>Manual review</h3>

      {reviews.length > 0 && (
        <ol className="review-history">
          {reviews.map((review) => (
            <li key={review.id}>
              <div className="review-line">
                <strong>{review.decision === "OVERRIDDEN" ? "Overridden" : "Confirmed"}</strong>
                {review.overrideStatus && (
                  <>
                    <span className="muted">to</span>
                    <StatusBadge status={review.overrideStatus} />
                  </>
                )}
              </div>
              <p>{review.reason}</p>
              <p className="muted review-meta">
                Account {review.reviewerId}, {formatDate(review.createdAt)}
              </p>
            </li>
          ))}
        </ol>
      )}

      <form className="review-form" onSubmit={handleSubmit} noValidate>
        <fieldset className="segmented">
          <legend className="sr-only">Decision</legend>
          <label className={decision === "CONFIRMED" ? "is-selected" : ""}>
            <input type="radio" name="decision" checked={decision === "CONFIRMED"} onChange={() => setDecision("CONFIRMED")} />
            Confirm result
          </label>
          <label className={decision === "OVERRIDDEN" ? "is-selected" : ""}>
            <input type="radio" name="decision" checked={decision === "OVERRIDDEN"} onChange={() => setDecision("OVERRIDDEN")} />
            Override status
          </label>
        </fieldset>

        {decision === "OVERRIDDEN" && (
          <div className="field">
            <label htmlFor={statusId}>New status</label>
            <select id={statusId} value={overrideStatus} onChange={(event) => setOverrideStatus(event.target.value)}>
              {OVERRIDE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {statusMeta(status).label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="field">
          <label htmlFor={reasonId}>Reason</label>
          <textarea
            id={reasonId}
            rows={3}
            maxLength={1000}
            value={reason}
            placeholder="e.g. Page loads after sign-in; the 403 is expected."
            onChange={(event) => setReason(event.target.value)}
          />
        </div>

        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="button button-primary" disabled={busy}>
          {busy ? "Saving…" : decision === "OVERRIDDEN" ? "Save override" : "Confirm result"}
        </button>
      </form>
    </section>
  );
}

// D-05: re-check just this row. The preview says whether it qualifies (failed,
// unsuitable or stale) and why a re-check may be blocked.
function RecheckLinkSection({ jobId, urlId, onOpenJob }) {
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    getRevalidationPreview(jobId, { urlId })
      .then((data) => {
        if (!cancelled) setPreview(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [jobId, urlId]);

  if (!preview) return null;

  const eligible = preview.eligibleUrlIds.includes(urlId);
  const blocker = preview.workspaceArchived
    ? "The workspace is archived."
    : preview.permissionDisabled
      ? "The workspace owner turned off re-checking for members."
      : preview.batchActive || preview.scopeOverlap
        ? "A scan of this file is already running."
        : preview.retryLimitReached
          ? "This job is already a re-check of a re-check."
          : preview.retryJobId
            ? ""
            : !eligible
              ? preview.freshUrlIds.includes(urlId)
                ? "Its saved result is still fresh, so a re-check would reuse it."
                : "It loaded normally, so it doesn't need a re-check."
              : "";

  async function start() {
    setBusy(true);
    setError("");
    try {
      const next = await revalidateJob(jobId, { urlId });
      onOpenJob(next.jobId);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <section className="drawer-section">
      <h3>Re-check this link</h3>
      {preview.retryJobId ? (
        <p className="muted">
          This job already has a re-check:{" "}
          <button type="button" className="link-button" onClick={() => onOpenJob(preview.retryJobId)}>
            job {preview.retryJobId}
          </button>
          .
        </p>
      ) : (
        <>
          <p className="muted">
            Starts a new job that scans only this URL again; this result stays as it is.{blocker && ` ${blocker}`}
          </p>
          <div className="button-row">
            <button type="button" className="button button-secondary" disabled={busy || Boolean(blocker)} onClick={start}>
              {busy ? "Starting…" : "Re-check this link"}
            </button>
          </div>
        </>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

// D-09 assignment rounds, newest first.
const ROUND_LABEL = { OPEN: "Open", COMPLETED: "Reviewed", CANCELLED: "Cancelled" };
const ROUND_TONE = { OPEN: "pending", COMPLETED: "ok", CANCELLED: "neutral" };
const historyDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

// Owners and admins pick a reviewer by name from the workspace's member
// directory; the selected userId goes to the existing assignment endpoint.
function AssignSection({ resultId, workspaces }) {
  // Post-D10: owners and workspace admins manage assignments (manageReviewAssignments).
  const managed = workspaces.filter((workspace) => workspace.capabilities?.manageReviewAssignments);
  const workspaceFieldId = useId();
  const assigneeFieldId = useId();
  const [workspaceId, setWorkspaceId] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [roster, setRoster] = useState({ workspaceId: null, members: null, error: "" });
  const [history, setHistory] = useState({ workspaceId: null, rounds: null });
  const [historyReload, setHistoryReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  // Workspaces may arrive after the drawer opens, so fall back to the first
  // one instead of trusting the initial state.
  const selectedId = managed.some((workspace) => workspace.id === Number(workspaceId))
    ? Number(workspaceId)
    : managed[0]?.id ?? null;

  useEffect(() => {
    if (!selectedId) return undefined;
    let cancelled = false;
    listWorkspaceMembers(selectedId)
      .then((members) => {
        if (!cancelled) setRoster({ workspaceId: selectedId, members, error: "" });
      })
      .catch((err) => {
        if (!cancelled) setRoster({ workspaceId: selectedId, members: null, error: err.message });
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  useEffect(() => {
    if (!selectedId) return undefined;
    let cancelled = false;
    listResultAssignments(selectedId, resultId)
      .then((rounds) => {
        if (!cancelled) setHistory({ workspaceId: selectedId, rounds });
      })
      .catch(() => {
        // 404 means the scan isn't saved to this workspace; show no history.
        if (!cancelled) setHistory({ workspaceId: selectedId, rounds: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, resultId, historyReload]);

  if (!selectedId) return null;

  const members = roster.workspaceId === selectedId ? roster.members : null;
  const rosterError = roster.workspaceId === selectedId ? roster.error : "";
  // Post-D10: the owner can't receive reviews, and members only while the
  // owner allows members to review. Everyone stays in the history names.
  const selectedWorkspace = managed.find((workspace) => workspace.id === selectedId);
  const membersMayReview = selectedWorkspace?.memberPermissions?.memberCanReview !== false;
  const eligible = (members ?? []).filter(
    (member) => member.role === "ADMIN" || (member.role === "MEMBER" && membersMayReview)
  );
  const chosen = eligible.find((member) => member.userId === Number(assigneeId));
  const rounds = history.workspaceId === selectedId ? history.rounds : null;
  const latest = rounds?.[0] ?? null;
  // D-09: assigning the same person again after they finished starts a new round.
  const restart = Boolean(chosen && latest?.status === "COMPLETED" && latest.assigneeId === chosen.userId);
  const nameOf = (userId) => members?.find((member) => member.userId === userId)?.fullName ?? `Account ${userId}`;

  async function run(action) {
    if (action === "assign" && !chosen) {
      setMessage({ tone: "error", text: "Choose a reviewer from the list." });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      if (action === "assign") {
        await assignResult(selectedId, resultId, chosen.userId, { restart });
        setMessage({
          tone: "ok",
          text: restart
            ? `New review round opened for ${chosen.fullName}.`
            : `Assigned to ${chosen.fullName}. It appears in their "Assigned to me" list.`,
        });
      } else {
        await unassignResult(selectedId, resultId);
        setMessage({ tone: "ok", text: "Assignment removed." });
      }
      setHistoryReload((count) => count + 1);
    } catch (err) {
      setMessage({
        tone: "error",
        text:
          err.status === 404 && err.message === "Scan result not found"
            ? "This scan isn't saved to that workspace."
            : err.message,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="drawer-section">
      <h3>Assign for review</h3>
      <p className="muted">Workspace owners and admins can ask a member to review this result.</p>
      <div className="assign-grid">
        <div className="field">
          <label htmlFor={workspaceFieldId}>Workspace</label>
          <select
            id={workspaceFieldId}
            value={selectedId}
            onChange={(event) => {
              setWorkspaceId(event.target.value);
              setAssigneeId("");
              setMessage(null);
            }}
          >
            {managed.map((workspace) => (
              <option key={workspace.id} value={workspace.id}>
                {workspace.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={assigneeFieldId}>Reviewer</label>
          <select
            id={assigneeFieldId}
            value={chosen ? String(chosen.userId) : ""}
            disabled={!members}
            onChange={(event) => setAssigneeId(event.target.value)}
          >
            <option value="">
              {!members
                ? rosterError
                  ? "Members unavailable"
                  : "Loading members…"
                : eligible.length
                  ? "Choose a reviewer"
                  : "No one can take reviews yet"}
            </option>
            {eligible.map((member) => (
              <option key={member.userId} value={member.userId}>
                {member.fullName} ({WORKSPACE_ROLES[member.role] ?? member.role}, account {member.userId})
              </option>
            ))}
          </select>
        </div>
      </div>
      {rosterError && (
        <p className="field-error" role="alert">
          The member list couldn't be loaded. {rosterError}
        </p>
      )}
      <div className="button-row">
        <button type="button" className="button button-secondary" disabled={busy} onClick={() => run("assign")}>
          {restart ? "Start new review round" : "Assign"}
        </button>
        <button
          type="button"
          className="button button-ghost"
          disabled={busy || latest?.status !== "OPEN"}
          onClick={() => run("unassign")}
        >
          Remove assignment
        </button>
      </div>
      {rounds && rounds.length > 0 && (
        <ul className="assign-history" aria-label="Assignment history">
          {rounds.slice(0, 5).map((round) => (
            <li key={round.id}>
              <span className={`pill tone-${ROUND_TONE[round.status] ?? "neutral"}`}>{ROUND_LABEL[round.status] ?? round.status}</span>
              <span>
                {nameOf(round.assigneeId)}, assigned {historyDate.format(new Date(round.assignedAt))}
                {round.resolvedAt && `, ${round.status === "COMPLETED" ? "reviewed" : "closed"} ${historyDate.format(new Date(round.resolvedAt))}`}
              </span>
            </li>
          ))}
        </ul>
      )}
      {message && (
        <p className={`banner banner-${message.tone}`} role={message.tone === "error" ? "alert" : "status"}>
          {message.text}
        </p>
      )}
    </section>
  );
}

export default ResultDrawer;

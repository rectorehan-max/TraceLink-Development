// Author: Rehan Recto
// Created date: 20261203
import { useEffect, useId, useState } from "react";

import { CircleAlert, Hourglass, LoaderCircle, Search, SearchX, X } from "lucide-react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import StatusBadge from "../components/StatusBadge";
import { EVALUATION_VALUES } from "../lib/status";
import { listFreshLinks, markLinksStale } from "../services/api";

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const formatDate = (value) => (value ? dateTime.format(new Date(value)) : "—");
const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

// "in 5 days", "in 3 hours": how long a fresh link stays reusable.
function untilText(value) {
  const minutes = Math.round((new Date(value).getTime() - Date.now()) / 60000);
  const abs = Math.abs(minutes);
  if (abs >= 1440) return relative.format(Math.round(minutes / 1440), "day");
  if (abs >= 60) return relative.format(Math.round(minutes / 60), "hour");
  return relative.format(minutes, "minute");
}

const STATES = [
  { id: "fresh", label: "Fresh", hint: "Reused by new scans without a new check" },
  { id: "stale", label: "Stale or expired", hint: "Checked again the next time they're scanned" },
  { id: "all", label: "All links", hint: "Every link saved in this space" },
];

const STATE_PILL = {
  FRESH: ["Fresh", "ok"],
  STALE: ["Stale", "warn"],
  EXPIRED: ["Expired", "neutral"],
};

const STALE_REASONS = {
  MARKED_BY_USER: "Marked stale by you or a teammate",
  LATER_CHECK_FAILED: "A later check of this link failed",
};

function evalPill(value) {
  const [label, tone] = EVALUATION_VALUES[value] ?? [String(value ?? "—").toLowerCase(), "neutral"];
  return <span className={`pill tone-${tone}`}>{label}</span>;
}

function EvaluationCell({ evaluation }) {
  if (!evaluation || evaluation.evaluationStatus !== "COMPLETED") {
    return <span className="muted">{evaluation ? "Evaluation failed" : "Not evaluated"}</span>;
  }
  return (
    <span className="fresh-eval" title={evaluation.explanation ?? undefined}>
      {evalPill(evaluation.relevance)}
      {evalPill(evaluation.keywordAlignment)}
    </span>
  );
}

function RecordDetail({ record, onClose, onOpenJob }) {
  const evaluation = record.evaluation;
  const rows = [
    ["Link", <code key="url" className="log-code">{record.url}</code>],
    ["Page title", record.pageTitle ?? "—"],
    ["Last checked", formatDate(record.checkedAt)],
    ["Fresh until", record.state === "STALE" ? "Marked stale" : `${formatDate(record.expiresAt)} (${untilText(record.expiresAt)})`],
  ];
  if (record.staleReason) rows.push(["Why it's stale", STALE_REASONS[record.staleReason] ?? record.staleReason]);
  if (evaluation?.evaluationStatus === "COMPLETED") {
    rows.push(
      ["Keyword", evaluation.targetKeyword],
      ["Relevance", evalPill(evaluation.relevance)],
      ["Content quality", evalPill(evaluation.quality)],
      ["Keyword alignment", evalPill(evaluation.keywordAlignment)],
      ["Spam signals", evalPill(evaluation.spamSignals)],
      ["Explanation", evaluation.explanation ?? "—"],
      ["Recommendation", evaluation.recommendation ?? "—"]
    );
  } else {
    rows.push(["AI evaluation", evaluation ? "The last evaluation failed." : "This page wasn't evaluated."]);
  }

  return (
    <section className="panel log-detail" aria-labelledby="fresh-detail-heading">
      <div className="panel-head">
        <div>
          <h2 id="fresh-detail-heading">Saved result</h2>
          <p>What a new scan reuses for this link</p>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close details">
          <X size={17} />
        </button>
      </div>
      <dl className="log-fields">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="panel-foot">
        <button type="button" className="button button-secondary" onClick={() => onOpenJob(record.jobId)}>
          Open the scan this came from
        </button>
      </div>
    </section>
  );
}

// Lists the links that a new scan in this space can reuse, and lets people
// mark one stale so it is checked again (status, page analysis and AI).
// Personal scans are private to you; a workspace's links are shared by its members.
function FreshLinks({ activeWorkspace, onOpenJob }) {
  const searchId = useId();
  const workspaceId = activeWorkspace?.id ?? null;

  const [state, setState] = useState("fresh");
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [run, setRun] = useState(0);
  const [list, setList] = useState({ key: null, data: null, error: null });
  const [selected, setSelected] = useState(() => new Set());
  const [openId, setOpenId] = useState(null);
  const [moreError, setMoreError] = useState("");
  const [notice, setNotice] = useState(null);
  const [marking, setMarking] = useState(false);

  const listKey = `${state}|${query}|${run}`;

  useEffect(() => {
    let cancelled = false;
    listFreshLinks({ workspaceId, state, q: query })
      .then((data) => {
        if (!cancelled) setList({ key: listKey, data, error: null });
      })
      .catch((error) => {
        if (!cancelled) setList({ key: listKey, data: null, error });
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, state, query, listKey]);

  const loading = list.key !== listKey;
  const data = loading ? null : list.data;
  const records = data?.records ?? null;
  const open = records?.find((record) => record.id === openId) ?? null;
  const days = data ? Math.round((data.freshnessHours / 24) * 10) / 10 : null;
  const scopeText = activeWorkspace
    ? `Shared with everyone in ${activeWorkspace.name}.`
    : "Only you can see these. Teammates' workspaces keep their own.";
  // D-07: marking stale is a refresh action; archived workspaces and members
  // without the refresh permission can only read.
  const markBlocked = !activeWorkspace
    ? ""
    : activeWorkspace.status === "ARCHIVED"
      ? "This workspace is archived, so its links can't be marked stale."
      : activeWorkspace.capabilities?.refreshScans === false
        ? activeWorkspace.role === "OWNER"
          ? "You own this workspace, so marking links stale is left to its admins and members. You can still review the list."
          : "The workspace owner has turned off re-checking for members, so you can't mark links stale here."
        : "";

  function reset(next = {}) {
    setSelected(new Set());
    setOpenId(null);
    setMoreError("");
    if ("state" in next) setState(next.state);
    if ("query" in next) setQuery(next.query);
    setRun((count) => count + 1);
  }

  function toggle(id) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function markStale(ids) {
    setMarking(true);
    setNotice(null);
    try {
      const { updated } = await markLinksStale(ids);
      setNotice({
        tone: "ok",
        text: `${updated} link${updated === 1 ? "" : "s"} marked stale. ${updated === 1 ? "It" : "They"}'ll be checked again, including the AI evaluation, the next time ${updated === 1 ? "it's" : "they're"} scanned.`,
      });
      reset();
    } catch (error) {
      setNotice({ tone: "error", text: error.status === 404 ? "Those links are already stale or no longer available." : error.message });
      if (error.status === 404) reset();
    } finally {
      setMarking(false);
    }
  }

  async function loadMore() {
    setMoreError("");
    try {
      const next = await listFreshLinks({ workspaceId, state, q: query, cursor: data.nextCursor });
      setList((current) => ({
        ...current,
        data: { ...current.data, records: [...current.data.records, ...next.records], nextCursor: next.nextCursor },
      }));
    } catch (error) {
      setMoreError(error.message);
    }
  }

  const selectable = records?.filter((record) => record.state === "FRESH") ?? [];
  const selectedIds = [...selected].filter((id) => selectable.some((record) => record.id === id));
  const allSelected = selectable.length > 0 && selectedIds.length === selectable.length;

  return (
    <div className="page">
      <PageHeader title="Fresh links">
        {days
          ? `A link checked in the last ${days} day${days === 1 ? "" : "s"} is reused by new scans: its status, page analysis and AI evaluation are copied instead of checked again. `
          : "Links checked recently are reused by new scans instead of being checked again. "}
        {scopeText}
      </PageHeader>

      {markBlocked && (
        <p className="banner banner-warn" role="status">
          {markBlocked}
        </p>
      )}

      <div className="fresh-tabs" role="tablist" aria-label="Link state">
        {STATES.map((item) => {
          const count = data ? (item.id === "fresh" ? data.counts.fresh : item.id === "stale" ? data.counts.stale : data.counts.fresh + data.counts.stale) : null;
          const isActive = state === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`log-tab${isActive ? " is-active" : ""}`}
              onClick={() => reset({ state: item.id })}
            >
              <span className="log-tab-title">{item.label}</span>
              <span className="log-tab-count">{count === null ? "—" : count.toLocaleString()}</span>
              <span className="log-tab-flag">{item.hint}</span>
            </button>
          );
        })}
      </div>

      {notice && (
        <p className={`banner banner-${notice.tone === "ok" ? "ok" : "error"} fresh-notice`} role="status">
          {notice.text}
        </p>
      )}

      <div className={`logs-layout${open ? " has-detail" : ""}`}>
        <section className="panel" aria-labelledby="fresh-list-heading">
          <div className="panel-head">
            <div>
              <h2 id="fresh-list-heading">{STATES.find((item) => item.id === state).label}</h2>
              <p>Most recently checked first.</p>
            </div>
            {selectedIds.length > 0 && (
              <button type="button" className="button button-secondary" disabled={marking || Boolean(markBlocked)} onClick={() => markStale(selectedIds)}>
                <Hourglass size={15} aria-hidden="true" />
                Mark {selectedIds.length} stale
              </button>
            )}
          </div>

          <form
            className="inline-form"
            onSubmit={(event) => {
              event.preventDefault();
              reset({ query: draft.trim() });
            }}
            noValidate
          >
            <div className="field field-grow">
              <label htmlFor={searchId}>Search links</label>
              <input
                id={searchId}
                type="text"
                autoComplete="off"
                placeholder="Part of a web address"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
            </div>
            <button type="submit" className="button button-primary">
              <Search size={16} aria-hidden="true" />
              Search
            </button>
            {query && (
              <button
                type="button"
                className="button button-ghost"
                onClick={() => {
                  setDraft("");
                  reset({ query: "" });
                }}
              >
                Clear
              </button>
            )}
          </form>

          {list.error && !loading ? (
            <div className="panel-body">
              <EmptyState icon={CircleAlert} tone="error" title="Links couldn't be loaded">
                {list.error.message}
              </EmptyState>
            </div>
          ) : !records ? (
            <div className="panel-body">
              <EmptyState icon={LoaderCircle} tone="loading" title="Loading links" />
            </div>
          ) : records.length === 0 ? (
            <div className="panel-body">
              <EmptyState icon={SearchX} title={query ? "No matching links" : state === "fresh" ? "No fresh links yet" : "Nothing here"}>
                {query
                  ? "Try another part of the address."
                  : state === "fresh"
                    ? "Links appear here after a scan finishes. Only working links are kept."
                    : "Links you mark stale, or that expire, appear here."}
              </EmptyState>
            </div>
          ) : (
            <div className="table-scroll table-flush">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col" className="fresh-check">
                      <input
                        type="checkbox"
                        aria-label="Select all fresh links on this page"
                        checked={allSelected}
                        disabled={selectable.length === 0}
                        onChange={() => setSelected(allSelected ? new Set() : new Set(selectable.map((record) => record.id)))}
                      />
                    </th>
                    <th scope="col">Link</th>
                    <th scope="col">State</th>
                    <th scope="col">Result</th>
                    <th scope="col">AI evaluation</th>
                    <th scope="col">Last checked</th>
                    <th scope="col">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((record) => {
                    const [label, tone] = STATE_PILL[record.state];
                    const isOpen = openId === record.id;
                    return (
                      <tr key={record.id} className={isOpen ? "is-selected" : undefined}>
                        <td className="fresh-check">
                          {record.state === "FRESH" && (
                            <input
                              type="checkbox"
                              aria-label={`Select ${record.url}`}
                              checked={selected.has(record.id)}
                              onChange={() => toggle(record.id)}
                            />
                          )}
                        </td>
                        <td>
                          <span className="fresh-url" title={record.url}>{record.url}</span>
                          {record.pageTitle && <span className="fresh-title">{record.pageTitle}</span>}
                        </td>
                        <td>
                          <span className={`pill tone-${tone}`}>{label}</span>
                          {record.state === "FRESH" && <span className="fresh-until">{untilText(record.expiresAt)}</span>}
                        </td>
                        <td>
                          <StatusBadge status={record.technicalStatus} />
                        </td>
                        <td>
                          <EvaluationCell evaluation={record.evaluation} />
                        </td>
                        <td className="col-time">{formatDate(record.checkedAt)}</td>
                        <td className="col-action">
                          <button
                            type="button"
                            className={`button button-small ${isOpen ? "button-primary" : "button-secondary"}`}
                            aria-pressed={isOpen}
                            onClick={() => setOpenId(isOpen ? null : record.id)}
                          >
                            {isOpen ? "Viewing" : "Details"}
                          </button>
                          {record.state === "FRESH" && (
                            <button
                              type="button"
                              className="button button-small button-ghost"
                              disabled={marking || Boolean(markBlocked)}
                              onClick={() => markStale([record.id])}
                            >
                              Mark stale
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {(data?.nextCursor && !loading) || moreError ? (
            <div className="panel-foot">
              {moreError && (
                <p className="field-error" role="alert">
                  {moreError}
                </p>
              )}
              {data?.nextCursor && (
                <button type="button" className="button button-ghost" onClick={loadMore}>
                  Show older links
                </button>
              )}
            </div>
          ) : null}
        </section>

        {open && <RecordDetail record={open} onClose={() => setOpenId(null)} onOpenJob={onOpenJob} />}
      </div>
    </div>
  );
}

export default FreshLinks;
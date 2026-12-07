// Author: Rehan Recto
// Created date: 20261203
import { useEffect, useId, useState } from "react";

import { Bot, CircleAlert, Database, Layers, LoaderCircle, RefreshCw, Search, SearchX, ServerCog, ShieldAlert, X } from "lucide-react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { getLogSummary, listLogs } from "../services/api";

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium" });
const formatTime = (value) => (value ? dateTime.format(new Date(value)) : "—");

// <---- Log Collection Settings START ---->
// One entry per MongoDB collection (Figure 15 of the paper). `columns` are the
// table columns, `filters` the dropdowns, `idFilter` the optional ID search.
const SEVERITY = ["INFO", "WARNING", "ERROR"];

const COLLECTIONS = [
  {
    id: "system_events",
    label: "System events",
    icon: ServerCog,
    hint: "Services starting, stopping and failing, and queue problems.",
    typeFilter: "event_type",
    filters: [
      { key: "severity", label: "Severity", values: SEVERITY },
      { key: "source_service", label: "Service", values: ["api", "worker"] },
    ],
    idFilter: { key: "scan_job_id", label: "Scan job ID" },
    columns: [
      { key: "event_type", label: "Event", kind: "event" },
      { key: "severity", label: "Severity", kind: "tone" },
      { key: "source_service", label: "Service" },
      { key: "message", label: "Message", kind: "note" },
    ],
  },
  {
    id: "processing_events",
    label: "Processing events",
    icon: Layers,
    hint: "Each URL check in a scan: checked, cached, retried or failed.",
    typeFilter: "event_type",
    filters: [{ key: "status", label: "Status", values: ["QUEUED", "RETRYING", "COMPLETED", "FAILED"] }],
    idFilter: { key: "scan_job_id", label: "Scan job ID" },
    columns: [
      { key: "event_type", label: "Event", kind: "event" },
      { key: "status", label: "Status", kind: "tone" },
      { key: "scan_job_id", label: "Job" },
      { key: "url_id", label: "URL" },
      { key: "duration_ms", label: "Time", kind: "ms" },
      { key: "failure_message", label: "Failure", kind: "note" },
    ],
  },
  {
    id: "security_events",
    label: "Security events",
    icon: ShieldAlert,
    hint: "Sign-ins, denied access, password and membership changes.",
    typeFilter: "event_type",
    adminOnly: true,
    filters: [
      { key: "severity", label: "Severity", values: SEVERITY },
      { key: "status", label: "Outcome", values: ["SUCCESS", "FAILURE", "DENIED"] },
    ],
    idFilter: { key: "actor_user_id", label: "Account ID" },
    columns: [
      { key: "event_type", label: "Event", kind: "event" },
      { key: "status", label: "Outcome", kind: "tone" },
      { key: "severity", label: "Severity", kind: "tone" },
      { key: "actor_user_id", label: "Account" },
      { key: "reason", label: "Reason", kind: "note" },
    ],
  },
  {
    id: "ai_operation_events",
    label: "AI operations",
    icon: Bot,
    hint: "Each AI evaluation request: provider, model, outcome and speed.",
    typeFilter: "request_status",
    typeLabel: "Outcome",
    filters: [],
    columns: [
      { key: "provider", label: "Provider" },
      { key: "model", label: "Model" },
      { key: "request_status", label: "Outcome", kind: "tone" },
      { key: "latency_ms", label: "Latency", kind: "ms" },
      { key: "error_message", label: "Error", kind: "note" },
    ],
  },
];

const RANGES = [
  { value: "", label: "All time" },
  { value: "1", label: "Last hour" },
  { value: "24", label: "Last 24 hours" },
  { value: "168", label: "Last 7 days" },
];

// Colour shows how much attention an event needs; the text says what it is.
const TONES = {
  INFO: "neutral",
  SUCCESS: "ok",
  COMPLETED: "ok",
  QUEUED: "pending",
  WARNING: "warn",
  RETRYING: "warn",
  DENIED: "warn",
  ERROR: "error",
  FAILED: "error",
  FAILURE: "error",
};
// <---- Log Collection Settings END ---->

const words = (value) => String(value).replaceAll("_", " ").toLowerCase();

function Cell({ column, event }) {
  const value = event[column.key];
  if (value === undefined || value === null || value === "") return <span className="muted">—</span>;
  if (column.kind === "tone") {
    return <span className={`pill tone-${TONES[value] ?? "neutral"}`}>{words(value)}</span>;
  }
  if (column.kind === "event") return <code className="log-code">{value}</code>;
  if (column.kind === "ms") return <span className="log-num">{Number(value).toLocaleString()} ms</span>;
  if (column.kind === "note") return <span className="log-note" title={String(value)}>{value}</span>;
  return String(value);
}

// Every stored field, in the order it was written, with metadata as JSON.
function EventDetail({ event, collection, onClose }) {
  const { id, metadata, ...fields } = event;
  return (
    <section className="panel log-detail" aria-labelledby="log-detail-heading">
      <div className="panel-head">
        <div>
          <h2 id="log-detail-heading">Event details</h2>
          <p>{collection.label}</p>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close details">
          <X size={17} />
        </button>
      </div>
      <dl className="log-fields">
        <div>
          <dt>Log ID</dt>
          <dd><code className="log-code">{id}</code></dd>
        </div>
        {Object.entries(fields).map(([key, value]) => (
          <div key={key}>
            <dt>{words(key)}</dt>
            <dd>{key === "timestamp" ? formatTime(value) : <code className="log-code">{String(value)}</code>}</dd>
          </div>
        ))}
      </dl>
      {metadata && (
        <div className="panel-body">
          <h3 className="admin-subhead">Metadata</h3>
          <pre className="log-json">{JSON.stringify(metadata, null, 2)}</pre>
        </div>
      )}
    </section>
  );
}

const EMPTY_DRAFT = { type: "", search: "", id: "", range: "", extra: {} };

function LogTable({ collection, eventTypes, reloadToken }) {
  const searchFieldId = useId();
  const typeFieldId = useId();
  const idFieldId = useId();
  const rangeFieldId = useId();

  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [applied, setApplied] = useState({ query: {}, run: 0 });
  const [list, setList] = useState({ key: null, data: null, error: null });
  const [moreError, setMoreError] = useState("");
  const [selectedId, setSelectedId] = useState(null);

  const listKey = `${JSON.stringify(applied.query)}|${applied.run}|${reloadToken}`;

  useEffect(() => {
    let cancelled = false;
    listLogs(collection.id, applied.query)
      .then((data) => {
        if (!cancelled) setList({ key: listKey, data, error: null });
      })
      .catch((error) => {
        if (!cancelled) setList({ key: listKey, data: null, error });
      });
    return () => {
      cancelled = true;
    };
  }, [collection.id, applied, listKey]);

  const loading = list.key !== listKey;
  const data = loading ? null : list.data;
  const events = data?.events ?? null;
  const selected = events?.find((event) => event.id === selectedId) ?? null;
  const filtered = Object.keys(applied.query).length > 0;

  function buildQuery() {
    const query = { ...draft.extra };
    if (draft.type) query[collection.typeFilter] = draft.type;
    if (draft.search.trim()) query.q = draft.search.trim();
    if (draft.id.trim()) query[collection.idFilter.key] = draft.id.trim();
    if (draft.range) query.from = new Date(Date.now() - Number(draft.range) * 60 * 60 * 1000).toISOString();
    for (const key of Object.keys(query)) if (!query[key]) delete query[key];
    return query;
  }

  function handleSearch(event) {
    event.preventDefault();
    setMoreError("");
    setSelectedId(null);
    setApplied((current) => ({ query: buildQuery(), run: current.run + 1 }));
  }

  function handleClear() {
    setDraft(EMPTY_DRAFT);
    setMoreError("");
    setSelectedId(null);
    setApplied((current) => ({ query: {}, run: current.run + 1 }));
  }

  async function loadMore() {
    setMoreError("");
    try {
      const next = await listLogs(collection.id, { ...applied.query, before: data.nextBefore });
      setList((current) => ({
        ...current,
        data: { ...current.data, events: [...current.data.events, ...next.events], nextBefore: next.nextBefore },
      }));
    } catch (error) {
      setMoreError(error.message);
    }
  }

  return (
    <div className={`logs-layout${selected ? " has-detail" : ""}`}>
      <section className="panel" aria-labelledby="log-list-heading">
        <div className="panel-head">
          <div>
            <h2 id="log-list-heading">{collection.label}</h2>
            <p>{collection.hint} Newest first.</p>
          </div>
        </div>

        <form className="inline-form" onSubmit={handleSearch} noValidate>
          <div className="field">
            <label htmlFor={typeFieldId}>{collection.typeLabel ?? "Event type"}</label>
            <select id={typeFieldId} value={draft.type} onChange={(event) => setDraft({ ...draft, type: event.target.value })}>
              <option value="">Any</option>
              {eventTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>
          {collection.filters.map((filter) => (
            <div className="field" key={filter.key}>
              <label htmlFor={`${typeFieldId}-${filter.key}`}>{filter.label}</label>
              <select
                id={`${typeFieldId}-${filter.key}`}
                value={draft.extra[filter.key] ?? ""}
                onChange={(event) => setDraft({ ...draft, extra: { ...draft.extra, [filter.key]: event.target.value } })}
              >
                <option value="">Any</option>
                {filter.values.map((value) => (
                  <option key={value} value={value}>
                    {words(value)}
                  </option>
                ))}
              </select>
            </div>
          ))}
          <div className="field">
            <label htmlFor={rangeFieldId}>Time</label>
            <select id={rangeFieldId} value={draft.range} onChange={(event) => setDraft({ ...draft, range: event.target.value })}>
              {RANGES.map((range) => (
                <option key={range.value} value={range.value}>
                  {range.label}
                </option>
              ))}
            </select>
          </div>
          {collection.idFilter && (
            <div className="field log-id-field">
              <label htmlFor={idFieldId}>{collection.idFilter.label}</label>
              <input
                id={idFieldId}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="e.g. 42"
                value={draft.id}
                onChange={(event) => setDraft({ ...draft, id: event.target.value.replace(/\D/g, "") })}
              />
            </div>
          )}
          <div className="field field-grow">
            <label htmlFor={searchFieldId}>Search text</label>
            <input
              id={searchFieldId}
              type="text"
              autoComplete="off"
              placeholder="Message, reason or request ID"
              value={draft.search}
              onChange={(event) => setDraft({ ...draft, search: event.target.value })}
            />
          </div>
          <button type="submit" className="button button-primary">
            <Search size={16} aria-hidden="true" />
            Search
          </button>
          {filtered && (
            <button type="button" className="button button-ghost" onClick={handleClear}>
              Clear
            </button>
          )}
        </form>

        {list.error && !loading ? (
          <div className="panel-body">
            <EmptyState icon={CircleAlert} tone="error" title="Logs couldn't be loaded">
              {list.error.status === 403 ? "These logs are for administrator accounts." : list.error.message}
            </EmptyState>
          </div>
        ) : !events ? (
          <div className="panel-body">
            <EmptyState icon={LoaderCircle} tone="loading" title="Loading events" />
          </div>
        ) : events.length === 0 ? (
          <div className="panel-body">
            <EmptyState icon={SearchX} title={filtered ? "No matching events" : "No events yet"}>
              {filtered ? "Try a wider time range or fewer filters." : "Events appear here as the system is used."}
            </EmptyState>
          </div>
        ) : (
          <div className="table-scroll table-flush">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  {collection.columns.map((column) => (
                    <th key={column.key} scope="col">
                      {column.label}
                    </th>
                  ))}
                  <th scope="col">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => {
                  const active = selectedId === event.id;
                  return (
                    <tr key={event.id} className={active ? "is-selected" : undefined}>
                      <td className="col-time">{formatTime(event.timestamp)}</td>
                      {collection.columns.map((column) => (
                        <td key={column.key}>
                          <Cell column={column} event={event} />
                        </td>
                      ))}
                      <td className="col-action">
                        <button
                          type="button"
                          className={`button button-small ${active ? "button-primary" : "button-secondary"}`}
                          aria-pressed={active}
                          onClick={() => setSelectedId(active ? null : event.id)}
                        >
                          {active ? "Viewing" : "Details"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {(data?.nextBefore && !loading) || moreError ? (
          <div className="panel-foot">
            {moreError && (
              <p className="field-error" role="alert">
                {moreError}
              </p>
            )}
            {data?.nextBefore && (
              <button type="button" className="button button-ghost" onClick={loadMore}>
                Show older events
              </button>
            )}
          </div>
        ) : null}
      </section>

      {selected && <EventDetail event={selected} collection={collection} onClose={() => setSelectedId(null)} />}
    </div>
  );
}

// Internal administrators and operators: the four structured log collections
// stored in MongoDB (US-ADM-05, US-ADM-11). Read-only. Security events are for
// administrators only; the API enforces both rules.
function Logs() {
  const [summary, setSummary] = useState({ key: null, data: null, error: null });
  const [reload, setReload] = useState(0);
  const [activeId, setActiveId] = useState("system_events");

  useEffect(() => {
    let cancelled = false;
    getLogSummary()
      .then((data) => {
        if (!cancelled) setSummary({ key: reload, data, error: null });
      })
      .catch((error) => {
        if (!cancelled) setSummary({ key: reload, data: null, error });
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const refreshing = summary.key !== reload && summary.key !== null;
  const { data, error } = summary;
  const visible = data?.collections ? COLLECTIONS.filter((collection) => data.collections[collection.id]) : [];
  const active = visible.find((collection) => collection.id === activeId) ?? visible[0];

  let body;
  if (error) {
    body = (
      <EmptyState icon={CircleAlert} tone="error" title="Logs couldn't be loaded">
        {error.status === 403 ? "This screen is for internal administrator and operator accounts." : error.message}
      </EmptyState>
    );
  } else if (summary.key === null) {
    body = <EmptyState icon={LoaderCircle} tone="loading" title="Loading logs" />;
  } else if (!data.configured) {
    body = (
      <EmptyState icon={Database} title="Logging isn't switched on">
        This server has no MongoDB connection, so no events are being recorded. Add MONGODB_URI to the API's .env file,
        then restart the API and the worker.
      </EmptyState>
    );
  } else if (!data.connected) {
    body = (
      <EmptyState icon={CircleAlert} tone="error" title="MongoDB can't be reached">
        The connection string is set, but the API couldn't connect. Check your network and the MONGODB_URI value, then
        check again. The API retries about every 30 seconds.
      </EmptyState>
    );
  } else {
    body = (
      <>
        <div className="log-tabs" role="tablist" aria-label="Log collections">
          {visible.map((collection) => {
            const Icon = collection.icon;
            const counts = data.collections[collection.id];
            const isActive = active?.id === collection.id;
            return (
              <button
                key={collection.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`log-tab${isActive ? " is-active" : ""}`}
                onClick={() => setActiveId(collection.id)}
              >
                <span className="log-tab-title">
                  <Icon size={17} aria-hidden="true" />
                  {collection.label}
                </span>
                <span className="log-tab-count">
                  {counts.last24h.toLocaleString()} <small>in 24 hours</small>
                </span>
                <span className={`log-tab-flag${counts.attention ? " has-attention" : ""}`}>
                  {counts.attention ? `${counts.attention.toLocaleString()} need attention` : "Nothing to review"}
                </span>
              </button>
            );
          })}
        </div>
        {active && (
          <LogTable
            key={active.id}
            collection={active}
            eventTypes={data.collections[active.id].options}
            reloadToken={reload}
          />
        )}
        <p className="panel-note">
          Events are deleted automatically after {data.retentionDays} days. Passwords, tokens and full URLs are never
          written to the logs.
        </p>
      </>
    );
  }

  return (
    <div className="page">
      <PageHeader
        title="System logs"
        actions={
          <button type="button" className="button button-secondary" onClick={() => setReload((count) => count + 1)} disabled={refreshing}>
            <RefreshCw size={15} aria-hidden="true" />
            Refresh
          </button>
        }
      >
        Structured events from the API and worker, grouped by what produced them. Read-only.
      </PageHeader>
      {body}
    </div>
  );
}

export default Logs;
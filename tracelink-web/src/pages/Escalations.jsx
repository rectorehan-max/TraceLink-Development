import { useEffect, useId, useState } from "react";

import { CircleAlert, Inbox, LoaderCircle, RefreshCw } from "lucide-react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { listEscalations, resolveEscalation } from "../services/api";
import { TICKET_SEVERITIES, ticketIssueLabel } from "../lib/status";

// SRS FR-8.2 / UC-07, ADR 084: System Administrators are the only receivers
// of escalated tickets. Two origins share this queue: IT Support escalating an
// ordinary ticket, and a Platform Operator escalating their own incident
// directly. The administrator resolves; the requester reads the resolution.
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function Escalations() {
  const [tickets, setTickets] = useState(null);
  const [error, setError] = useState(null);
  const [reload, setReload] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [showResolved, setShowResolved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    listEscalations(undefined, 100)
      .then((data) => {
        if (!cancelled) {
          setTickets(data.tickets);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err);
      })
      .finally(() => {
        if (!cancelled) setRefreshing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  function replace(updated) {
    setTickets((current) => current.map((ticket) => (ticket.id === updated.id ? updated : ticket)));
  }

  const open = (tickets ?? []).filter((ticket) => ticket.status !== "RESOLVED");
  const resolved = (tickets ?? []).filter((ticket) => ticket.status === "RESOLVED");
  const shown = showResolved ? resolved : open;

  return (
    <div className="page">
      <PageHeader
        title="Escalated tickets"
        actions={
          <button
            type="button"
            className="button button-secondary"
            disabled={refreshing}
            onClick={() => {
              setRefreshing(true);
              setReload((count) => count + 1);
            }}
          >
            <RefreshCw size={15} aria-hidden="true" className={refreshing ? "spin" : undefined} />
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
        }
      >
        Tickets escalated to System Administrators, by IT Support or directly by a Platform Operator. Resolve them here; the
        requester reads your note. Resolved tickets are read-only.
      </PageHeader>

      {error ? (
        <EmptyState icon={CircleAlert} tone="error" title="Escalations couldn't be loaded">
          {error.status === 403 ? "This screen is for system administrators." : error.message}
        </EmptyState>
      ) : !tickets ? (
        <EmptyState icon={LoaderCircle} tone="loading" title="Loading escalations" />
      ) : (
        <section className="panel">
          <div className="tabs" role="tablist" aria-label="Escalation status">
            <button type="button" role="tab" aria-selected={!showResolved} className={!showResolved ? "is-active" : undefined} onClick={() => setShowResolved(false)}>
              Open ({open.length})
            </button>
            <button type="button" role="tab" aria-selected={showResolved} className={showResolved ? "is-active" : undefined} onClick={() => setShowResolved(true)}>
              Resolved ({resolved.length})
            </button>
          </div>
          {shown.length === 0 ? (
            <div className="panel-body">
              <EmptyState icon={Inbox} title={showResolved ? "Nothing resolved yet" : "No open escalations"}>
                {showResolved
                  ? "Escalations you resolve appear here."
                  : "When IT Support or a Platform Operator escalates a ticket to System Administrators, it appears here."}
              </EmptyState>
            </div>
          ) : (
            <ul className="escalation-list">
              {shown.map((ticket) => (
                <EscalationItem
                  key={ticket.id}
                  ticket={ticket}
                  onUpdated={replace}
                  onStale={() => setReload((count) => count + 1)}
                />
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function EscalationItem({ ticket, onUpdated, onStale }) {
  // ADR 084: a direct incident is escalated by the Operator who reported it.
  const direct = ticket.escalatedById != null && ticket.escalatedById === ticket.requesterId;

  const noteId = useId();
  const [resolution, setResolution] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function resolve() {
    if (!resolution.trim()) {
      setError("Write a resolution note first. The requester sees it.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { ticket: updated } = await resolveEscalation(ticket.id, resolution.trim());
      onUpdated(updated);
    } catch (err) {
      // D-10: already resolved elsewhere; reload so the list is current.
      if (err.code === "TICKET_RESOLVED") {
        setError(`${err.message}. The list was refreshed.`);
        onStale();
      } else {
        setError(err.message);
      }
      setBusy(false);
    }
  }

  return (
    <li className="escalation">
      <div className="escalation-head">
        <strong>
          Ticket {ticket.id}: {ticket.subject}
        </strong>
        {/* T4-DEF-05: the same severity and status pills the requester sees on their ticket. */}
        <span className="escalation-pills">
          {ticket.severity && (
            <span className={`pill tone-${TICKET_SEVERITIES[ticket.severity]?.tone ?? "neutral"}`}>
              {TICKET_SEVERITIES[ticket.severity]?.label ?? ticket.severity}
            </span>
          )}
          <span className={`pill tone-${ticket.status === "RESOLVED" ? "ok" : "warn"}`}>{ticket.status === "RESOLVED" ? "Resolved" : "Escalated"}</span>
        </span>
      </div>
      <p className="muted">
        {ticketIssueLabel(ticket.issueType)}
        {ticket.workspace?.name ? ` · ${ticket.workspace.name}` : ""} · opened {dateTime.format(new Date(ticket.createdAt))} by account{" "}
        {ticket.requesterId}
      </p>
      <p className="muted">
        {direct ? "Reported directly by Platform Operator account" : "Escalated by IT Support account"} {ticket.escalatedById}
        {ticket.escalatedAt ? `, ${dateTime.format(new Date(ticket.escalatedAt))}` : ""}
        {ticket.legacyReroutedAt
          ? ` · moved here from the Platform Operator queue by a system update on ${dateTime.format(new Date(ticket.legacyReroutedAt))}`
          : ""}
      </p>
      <dl className="escalation-facts">
        <div>
          <dt>Request</dt>
          <dd>{ticket.description}</dd>
        </div>
        <div>
          <dt>{direct ? "Operator justification" : "Support evidence"}</dt>
          <dd>{ticket.escalationNote}</dd>
        </div>
        {ticket.operatorHandoffNote && (
          <div>
            <dt>
              Operator handoff
              {ticket.operatorHandoffAt ? `, ${dateTime.format(new Date(ticket.operatorHandoffAt))}` : ""}
              {ticket.operatorHandoffById ? ` by account ${ticket.operatorHandoffById}` : ""}
            </dt>
            <dd>{ticket.operatorHandoffNote}</dd>
          </div>
        )}
        {ticket.resolution && (
          <div>
            <dt>Resolution</dt>
            <dd>{ticket.resolution}</dd>
          </div>
        )}
      </dl>
      {ticket.status !== "RESOLVED" && (
        <div className="form-stack">
          <div className="field">
            <label htmlFor={noteId}>Resolution note</label>
            <textarea id={noteId} rows={3} maxLength={4000} value={resolution} onChange={(event) => setResolution(event.target.value)} />
          </div>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          <div className="button-row">
            <button type="button" className="button button-primary" onClick={resolve} disabled={busy}>
              {busy ? "Resolving…" : "Resolve escalated ticket"}
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

export default Escalations;

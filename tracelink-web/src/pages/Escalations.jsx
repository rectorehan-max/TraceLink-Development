import { useEffect, useId, useState } from "react";

import { CircleAlert, Inbox, LoaderCircle, RefreshCw } from "lucide-react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { listEscalations, resolveEscalation } from "../services/api";

// SRS FR-8.2 / UC-07 step 4: tickets that support staff escalated to this
// account's internal role (System Administrators or Platform Operators).
// The receiving role resolves them; the requester sees the resolution.
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const ROLE_LABELS = { ADMIN: "System Administrators", OPERATOR: "Platform Operators" };

function Escalations({ account }) {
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
        Support tickets handed to {ROLE_LABELS[account.internalRole] ?? "your role"} with the support team's evidence. Resolve
        them here; the requester reads your note.
      </PageHeader>

      {error ? (
        <EmptyState icon={CircleAlert} tone="error" title="Escalations couldn't be loaded">
          {error.status === 403 ? "This screen is for system administrators and platform operators." : error.message}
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
                {showResolved ? "Escalations you resolve appear here." : "When support staff escalate a ticket to your role, it appears here."}
              </EmptyState>
            </div>
          ) : (
            <ul className="escalation-list">
              {shown.map((ticket) => (
                <EscalationItem key={ticket.id} ticket={ticket} onUpdated={replace} />
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function EscalationItem({ ticket, onUpdated }) {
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
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <li className="escalation">
      <div className="escalation-head">
        <strong>
          Ticket {ticket.id}: {ticket.subject}
        </strong>
        <span className={`pill tone-${ticket.status === "RESOLVED" ? "ok" : "warn"}`}>{ticket.status === "RESOLVED" ? "Resolved" : "Escalated"}</span>
      </div>
      <p className="muted">
        From account {ticket.requesterId} · escalated {ticket.escalatedAt ? dateTime.format(new Date(ticket.escalatedAt)) : ""} by account{" "}
        {ticket.escalatedById}
      </p>
      <dl className="escalation-facts">
        <div>
          <dt>Request</dt>
          <dd>{ticket.description}</dd>
        </div>
        <div>
          <dt>Support evidence</dt>
          <dd>{ticket.escalationNote}</dd>
        </div>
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
          <div>
            <button type="button" className="button button-primary" onClick={resolve} disabled={busy}>
              {busy ? "Resolving…" : "Resolve ticket"}
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

export default Escalations;

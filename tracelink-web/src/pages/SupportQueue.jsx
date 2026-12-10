import { useEffect, useId, useState } from "react";

import { CircleAlert, Inbox, LoaderCircle, RefreshCw } from "lucide-react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { assignTicket, escalateTicket, listSupportQueue, resolveTicket } from "../services/api";

// ADR 084: Support escalates only to System Administrators. OPERATOR stays as
// a label for older tickets routed there before the change.
const ESCALATION_ROLES = { ADMIN: "System Administrators", OPERATOR: "Platform Operators (earlier routing)" };
import { TicketItem } from "./Support";

const REFRESH_MS = 30000;
const timeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: "short" });

// Internal support staff: every ticket from every account, newest first, with
// assign and resolve. Refreshes on its own so new tickets show up without a reload.
function SupportQueue({ account }) {
  const [tickets, setTickets] = useState(null);
  const [nextBeforeId, setNextBeforeId] = useState(null);
  const [error, setError] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [reload, setReload] = useState(0);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    listSupportQueue()
      .then((data) => {
        if (cancelled) return;
        setTickets(data.tickets);
        setNextBeforeId(data.nextBeforeId);
        setError(null);
        setUpdatedAt(new Date());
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

  useEffect(() => {
    const timer = setInterval(() => setReload((count) => count + 1), REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  async function loadMore() {
    try {
      const data = await listSupportQueue(nextBeforeId);
      setTickets((current) => [...current, ...data.tickets]);
      setNextBeforeId(data.nextBeforeId);
    } catch (err) {
      setError(err);
    }
  }

  function replace(updated) {
    setTickets((current) => current.map((ticket) => (ticket.id === updated.id ? updated : ticket)));
  }

  const counts = (tickets ?? []).reduce((acc, ticket) => ({ ...acc, [ticket.status]: (acc[ticket.status] ?? 0) + 1 }), {});

  return (
    <div className="page">
      <PageHeader
        title="Support queue"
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
        Tickets from every TraceLink account. Open a ticket to assign it, resolve it with a note the requester can read, or escalate it to administrators or platform operators.
        {updatedAt && <span className="queue-updated"> Updated {timeFormat.format(updatedAt)}; refreshes every 30 seconds.</span>}
      </PageHeader>

      {tickets && tickets.length > 0 && (
        <>
        <p className="muted queue-note">
          {nextBeforeId
            ? `Counts cover the ${tickets.length} newest tickets. Show older tickets to include the rest.`
            : `Counts cover all ${tickets.length} ticket${tickets.length === 1 ? "" : "s"}.`}
        </p>
        <dl className="stats stats-inline">
          <div>
            <dt>Open</dt>
            <dd className={counts.OPEN ? "text-warn" : undefined}>{counts.OPEN ?? 0}</dd>
          </div>
          <div>
            <dt>Assigned</dt>
            <dd>{counts.ASSIGNED ?? 0}</dd>
          </div>
          <div>
            <dt>Resolved</dt>
            <dd className="text-ok">{counts.RESOLVED ?? 0}</dd>
          </div>
        </dl>
        </>
      )}

      <section className="panel">
        {error ? (
          <div className="panel-body">
            <EmptyState icon={CircleAlert} tone="error" title="The queue couldn't be loaded">
              {error.status === 403 ? "This screen is for internal support accounts." : error.message}
            </EmptyState>
          </div>
        ) : !tickets ? (
          <div className="panel-body">
            <EmptyState icon={LoaderCircle} tone="loading" title="Loading the queue" />
          </div>
        ) : tickets.length === 0 ? (
          <div className="panel-body">
            <EmptyState icon={Inbox} title="The queue is empty">
              New tickets from users appear here.
            </EmptyState>
          </div>
        ) : (
          <ul className="ticket-list">
            {tickets.map((ticket) => (
              <TicketItem
                key={ticket.id}
                ticket={ticket}
                open={openId === ticket.id}
                onToggle={() => setOpenId(openId === ticket.id ? null : ticket.id)}
              >
                <p className="muted">
                  From account {ticket.requesterId}
                  {ticket.assigneeId ? `, assigned to account ${ticket.assigneeId}` : ", not assigned yet"}
                </p>
                {ticket.status !== "RESOLVED" && (
                  <TicketActions
                    ticket={ticket}
                    accountId={account.id}
                    onUpdated={replace}
                    onStale={() => setReload((count) => count + 1)}
                  />
                )}
              </TicketItem>
            ))}
          </ul>
        )}
        {nextBeforeId && (
          <div className="panel-foot">
            <button type="button" className="button button-ghost" onClick={loadMore}>
              Show older tickets
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

function TicketActions({ ticket, accountId, onUpdated, onStale }) {
  const assigneeId = useId();
  const resolutionId = useId();
  const escalateNoteId = useId();
  const [assignee, setAssignee] = useState(String(ticket.assigneeId ?? accountId));
  const [resolution, setResolution] = useState("");
  const [escalating, setEscalating] = useState(false);
  const [evidence, setEvidence] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function run(action) {
    if (action === "assign" && !assignee) {
      setError("Enter the account ID of the support staff member to assign.");
      return;
    }
    if (action === "resolve" && !resolution.trim()) {
      setError("Write a resolution note first. The requester sees it.");
      return;
    }
    if (action === "escalate" && !evidence.trim()) {
      setError("Describe what you verified so the receiving team can act on it.");
      return;
    }
    setBusy(action);
    setError("");
    try {
      const { ticket: updated } =
        action === "assign"
          ? await assignTicket(ticket.id, Number(assignee))
          : action === "escalate"
            ? await escalateTicket(ticket.id, "ADMIN", evidence.trim())
            : await resolveTicket(ticket.id, resolution.trim());
      onUpdated(updated);
      // ADR 084: an escalated ticket leaves the ordinary queue, so reload it.
      if (action === "escalate") onStale();
    } catch (err) {
      // D-10: someone else escalated or resolved it first; reload the queue.
      if (err.code === "TICKET_ESCALATED" || err.code === "TICKET_RESOLVED") {
        setError(`${err.message}. The queue was refreshed.`);
        onStale();
      } else {
        setError(err.message);
      }
    } finally {
      setBusy("");
    }
  }

  // SRS FR-8.2 / FR-8.8: once escalated, the receiving role resolves it.
  if (ticket.escalatedToRole) {
    return (
      <div className="ticket-actions">
        <p className="banner banner-warn" role="status">
          Escalated to {ESCALATION_ROLES[ticket.escalatedToRole] ?? ticket.escalatedToRole}
          {ticket.escalatedAt ? ` on ${new Date(ticket.escalatedAt).toLocaleString()}` : ""}. They resolve it from their Escalated
          tickets screen; it can't be changed here.
        </p>
        {ticket.escalationNote && (
          <p className="muted">
            <strong>Evidence sent:</strong> {ticket.escalationNote}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="ticket-actions">
      <div className="inline-fields">
        <div className="field">
          <label htmlFor={assigneeId}>Assign to account</label>
          <input
            id={assigneeId}
            type="text"
            inputMode="numeric"
            value={assignee}
            onChange={(event) => setAssignee(event.target.value.replace(/\D/g, ""))}
          />
        </div>
        <button type="button" className="button button-secondary" disabled={Boolean(busy)} onClick={() => run("assign")}>
          {busy === "assign" ? "Assigning…" : ticket.assigneeId ? "Reassign" : "Assign"}
        </button>
      </div>
      <div className="field">
        <label htmlFor={resolutionId}>Resolution note</label>
        <textarea
          id={resolutionId}
          rows={3}
          maxLength={4000}
          value={resolution}
          placeholder="What was wrong and what you did. The requester sees this."
          onChange={(event) => setResolution(event.target.value)}
        />
      </div>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <div className="button-row">
        <button
          type="button"
          className="button button-primary"
          disabled={Boolean(busy)}
          onClick={() => run("resolve")}
        >
          {busy === "resolve" ? "Resolving…" : "Resolve ticket"}
        </button>
        <button type="button" className="button button-ghost" aria-expanded={escalating} onClick={() => setEscalating((open) => !open)}>
          {escalating ? "Cancel escalation" : "Escalate…"}
        </button>
      </div>
      {escalating && (
        <div className="escalate-form form-stack">
          <p className="muted">
            Hand this ticket to System Administrators when it needs their authority. It moves to their queue, they resolve it,
            and it leaves yours; your access doesn't change.
          </p>
          <p className="route-destination">
            Destination: <strong>System Administrators</strong>
          </p>
          <div className="field">
            <label htmlFor={escalateNoteId}>Evidence</label>
            <textarea
              id={escalateNoteId}
              rows={3}
              maxLength={2000}
              value={evidence}
              placeholder="What you checked and found, e.g. log entries, job IDs, account IDs."
              onChange={(event) => setEvidence(event.target.value)}
            />
          </div>
          <div>
            <button type="button" className="button button-secondary" disabled={Boolean(busy)} onClick={() => run("escalate")}>
              {busy === "escalate" ? "Escalating…" : "Escalate to System Administrator"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default SupportQueue;

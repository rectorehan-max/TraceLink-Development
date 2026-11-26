import { useEffect, useId, useState } from "react";

import { CircleAlert, Inbox, LoaderCircle } from "lucide-react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { assignTicket, listSupportQueue, resolveTicket } from "../services/api";
import { TicketItem } from "./Support";

// Internal support staff: every ticket, newest first, with assign and resolve.
function SupportQueue({ account }) {
  const [tickets, setTickets] = useState(null);
  const [nextBeforeId, setNextBeforeId] = useState(null);
  const [error, setError] = useState(null);
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    listSupportQueue()
      .then((data) => {
        if (cancelled) return;
        setTickets(data.tickets);
        setNextBeforeId(data.nextBeforeId);
      })
      .catch((err) => {
        if (!cancelled) setError(err);
      });
    return () => {
      cancelled = true;
    };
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
      <PageHeader title="Support queue">
        Tickets from all TraceLink users. Assign one to a support account, then resolve it with a note the requester can read.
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
                  <TicketActions ticket={ticket} accountId={account.id} onUpdated={replace} />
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

function TicketActions({ ticket, accountId, onUpdated }) {
  const assigneeId = useId();
  const resolutionId = useId();
  const [assignee, setAssignee] = useState(String(ticket.assigneeId ?? accountId));
  const [resolution, setResolution] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function run(action) {
    setBusy(action);
    setError("");
    try {
      const { ticket: updated } =
        action === "assign"
          ? await assignTicket(ticket.id, Number(assignee))
          : await resolveTicket(ticket.id, resolution.trim());
      onUpdated(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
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
        <button type="button" className="button button-secondary" disabled={Boolean(busy) || !assignee} onClick={() => run("assign")}>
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
          disabled={Boolean(busy) || !resolution.trim()}
          onClick={() => run("resolve")}
        >
          {busy === "resolve" ? "Resolving…" : "Resolve ticket"}
        </button>
      </div>
    </div>
  );
}

export default SupportQueue;

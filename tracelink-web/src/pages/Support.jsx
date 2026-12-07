import { useEffect, useId, useState } from "react";

import { CircleAlert, LifeBuoy, LoaderCircle } from "lucide-react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { createTicket, listMyTickets } from "../services/api";
import { TICKET_ISSUE_TYPES, TICKET_SEVERITIES, TICKET_STATUS } from "../lib/status";

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function TicketStatus({ status }) {
  const meta = TICKET_STATUS[status] ?? { label: status, tone: "neutral" };
  return <span className={`pill tone-${meta.tone}`}>{meta.label}</span>;
}

// Requester view: raise a ticket and follow the ones you've raised.
function Support({ workspaces = [] }) {
  const subjectId = useId();
  const descriptionId = useId();
  const issueId = useId();
  const severityId = useId();
  const workspaceFieldId = useId();
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [issueType, setIssueType] = useState("OTHER");
  const [severity, setSeverity] = useState("MEDIUM");
  const [workspaceId, setWorkspaceId] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");

  const [tickets, setTickets] = useState(null);
  const [nextBeforeId, setNextBeforeId] = useState(null);
  const [error, setError] = useState(null);
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    listMyTickets()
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
      const data = await listMyTickets(nextBeforeId);
      setTickets((current) => [...current, ...data.tickets]);
      setNextBeforeId(data.nextBeforeId);
    } catch (err) {
      setError(err);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!subject.trim() || !description.trim()) {
      setFormError("Add a subject and describe what happened.");
      return;
    }
    setBusy(true);
    setFormError("");
    setNotice("");
    try {
      const { ticket } = await createTicket(subject.trim(), description.trim(), {
        issueType,
        severity,
        workspaceId: workspaceId ? Number(workspaceId) : null,
      });
      const workspace = workspaces.find((item) => String(item.id) === workspaceId);
      setTickets((current) => [{ ...ticket, workspace: workspace ? { id: workspace.id, name: workspace.name } : null }, ...(current ?? [])]);
      setSubject("");
      setDescription("");
      setIssueType("OTHER");
      setSeverity("MEDIUM");
      setWorkspaceId("");
      setNotice(`Ticket ${ticket.id} sent. Support will reply here.`);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <PageHeader title="Support">
        Report a problem with an upload, a scan or your account. You can follow each ticket here.
      </PageHeader>

      <div className="split">
        <section className="panel" aria-labelledby="tickets-heading">
          <div className="panel-head">
            <div>
              <h2 id="tickets-heading">Your tickets</h2>
            </div>
          </div>
          {error ? (
            <div className="panel-body">
              <EmptyState icon={CircleAlert} tone="error" title="Tickets couldn't be loaded">
                {error.message}
              </EmptyState>
            </div>
          ) : !tickets ? (
            <div className="panel-body">
              <EmptyState icon={LoaderCircle} tone="loading" title="Loading tickets" />
            </div>
          ) : tickets.length === 0 ? (
            <div className="panel-body">
              <EmptyState icon={LifeBuoy} title="No tickets yet">
                Use the form to tell support what went wrong.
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
                />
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

        <section className="panel split-side" aria-labelledby="new-ticket-heading">
          <div className="panel-head">
            <div>
              <h2 id="new-ticket-heading">New ticket</h2>
              <p>Include the job number if it's about a scan.</p>
            </div>
          </div>
          <form className="panel-body form-stack" onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor={issueId}>What is it about?</label>
              <select id={issueId} value={issueType} onChange={(event) => setIssueType(event.target.value)}>
                {Object.entries(TICKET_ISSUE_TYPES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor={severityId}>How much is it blocking you?</label>
              <select id={severityId} value={severity} onChange={(event) => setSeverity(event.target.value)}>
                <option value="LOW">Low: a question or small issue</option>
                <option value="MEDIUM">Medium: slows my work down</option>
                <option value="HIGH">High: I can't finish a task</option>
                <option value="CRITICAL">Critical: TraceLink is unusable or data is at risk</option>
              </select>
            </div>
            {workspaces.length > 0 && (
              <div className="field">
                <label htmlFor={workspaceFieldId}>
                  Workspace <span className="muted">(optional)</span>
                </label>
                <select id={workspaceFieldId} value={workspaceId} onChange={(event) => setWorkspaceId(event.target.value)}>
                  <option value="">Not about a workspace</option>
                  {workspaces.map((workspace) => (
                    <option key={workspace.id} value={workspace.id}>
                      {workspace.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="field">
              <label htmlFor={subjectId}>Subject</label>
              <input id={subjectId} type="text" maxLength={150} value={subject} onChange={(event) => setSubject(event.target.value)} />
            </div>
            <div className="field">
              <label htmlFor={descriptionId}>What happened?</label>
              <textarea
                id={descriptionId}
                rows={6}
                maxLength={4000}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </div>
            {formError && (
              <p className="field-error" role="alert">
                {formError}
              </p>
            )}
            {notice && (
              <p className="banner banner-ok" role="status">
                {notice}
              </p>
            )}
            <button type="submit" className="button button-primary" disabled={busy}>
              {busy ? "Sending…" : "Send ticket"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

export function TicketItem({ ticket, open, onToggle, children }) {
  return (
    <li className={`ticket${open ? " is-open" : ""}`}>
      <button type="button" className="ticket-summary" aria-expanded={open} onClick={onToggle}>
        <span className="ticket-main">
          <strong>{ticket.subject}</strong>
          <small>
            Ticket {ticket.id}, opened {dateTime.format(new Date(ticket.createdAt))}
          </small>
          <small className="block text-xs text-muted">
            {TICKET_ISSUE_TYPES[ticket.issueType] ?? "Something else"}
            {ticket.workspace?.name ? ` · ${ticket.workspace.name}` : ""}
          </small>
        </span>
        <span className="flex flex-wrap items-center justify-end gap-1.5">
          {ticket.severity && (
            <span className={`pill tone-${TICKET_SEVERITIES[ticket.severity]?.tone ?? "neutral"}`}>
              {TICKET_SEVERITIES[ticket.severity]?.label ?? ticket.severity}
            </span>
          )}
          <TicketStatus status={ticket.status} />
        </span>
      </button>
      {open && (
        <div className="ticket-body">
          <p className="ticket-text">{ticket.description}</p>
          {ticket.resolution && (
            <div className="ticket-resolution">
              <p className="muted">Resolution, {dateTime.format(new Date(ticket.resolvedAt))}</p>
              <p>{ticket.resolution}</p>
            </div>
          )}
          {children}
        </div>
      )}
    </li>
  );
}

export default Support;

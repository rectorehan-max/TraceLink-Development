import { useEffect, useId, useState } from "react";

import { ChevronDown, CircleAlert, LifeBuoy, LoaderCircle } from "lucide-react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { createDirectEscalation, createTicket, listMyTickets, newIdempotencyKey } from "../services/api";
import {
  TECHNICAL_INCIDENT_TYPES,
  TICKET_ISSUE_TYPES,
  TICKET_SEVERITIES,
  TICKET_STATUS,
  ticketIssueLabel,
} from "../lib/status";

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function TicketStatus({ status }) {
  const meta = TICKET_STATUS[status] ?? { label: status, tone: "neutral" };
  return <span className={`pill tone-${meta.tone}`}>{meta.label}</span>;
}

// Where an escalated ticket sits now. ADR 084: only System Administrators
// receive escalations; older tickets can still show the earlier Operator route.
function escalationText(ticket) {
  if (!ticket.escalatedToRole) return "";
  if (ticket.escalatedToRole === "OPERATOR") return "Escalated to Platform Operators (earlier routing)";
  if (ticket.legacyReroutedAt) {
    return `Escalated to System Administrators (moved there by a system update on ${dateTime.format(new Date(ticket.legacyReroutedAt))})`;
  }
  return "Escalated to System Administrators";
}

// Requester view: raise a ticket and follow the ones you've raised.
// mode "all" (SEO users): list and form side by side.
// Platform Operators get two pages (ADR 084): "report" (the form, with the
// choice of IT Support or a direct escalation to System Administrators) and
// "tickets" (My tickets).
function Support({ workspaces = [], mode = "all" }) {
  const subjectId = useId();
  const descriptionId = useId();
  const issueId = useId();
  const severityId = useId();
  const workspaceFieldId = useId();
  const noteId = useId();
  const routeName = useId();
  const [route, setRoute] = useState("support");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [issueType, setIssueType] = useState("OTHER");
  const [severity, setSeverity] = useState("MEDIUM");
  const [workspaceId, setWorkspaceId] = useState("");
  const [note, setNote] = useState("");
  // One key per incident: reused on a retry after a timeout, replaced after a
  // successful submission or when the user confirms a new incident.
  const [requestKey, setRequestKey] = useState(() => newIdempotencyKey());
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");

  const [tickets, setTickets] = useState(null);
  const [nextBeforeId, setNextBeforeId] = useState(null);
  const [error, setError] = useState(null);
  const [openId, setOpenId] = useState(null);

  const direct = mode === "report" && route === "admin";
  const showList = mode !== "report";
  const showForm = mode !== "tickets";

  useEffect(() => {
    if (!showList) return undefined;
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
  }, [showList]);

  async function loadMore() {
    try {
      const data = await listMyTickets(nextBeforeId);
      setTickets((current) => [...current, ...data.tickets]);
      setNextBeforeId(data.nextBeforeId);
    } catch (err) {
      setError(err);
    }
  }

  function chooseRoute(next) {
    setRoute(next);
    setFormError("");
    setNotice("");
    setConflict(false);
    // The two routes accept different categories.
    setIssueType(next === "admin" ? "TECHNICAL_INCIDENT" : "OTHER");
  }

  function resetForm() {
    setSubject("");
    setDescription("");
    setIssueType(direct ? "TECHNICAL_INCIDENT" : "OTHER");
    setSeverity("MEDIUM");
    setWorkspaceId("");
    setNote("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    if (!subject.trim() || !description.trim()) {
      setFormError("Add a subject and describe what happened.");
      return;
    }
    if (direct && !note.trim()) {
      setFormError("Explain why this needs a System Administrator rather than IT Support.");
      return;
    }
    setBusy(true);
    setFormError("");
    setNotice("");
    const fields = {
      subject: subject.trim(),
      description: description.trim(),
      issueType,
      severity,
      workspaceId: workspaceId ? Number(workspaceId) : null,
    };
    try {
      const { ticket } = direct
        ? await createDirectEscalation({ ...fields, note: note.trim() }, requestKey)
        : await createTicket(fields.subject, fields.description, fields);
      const workspace = workspaces.find((item) => String(item.id) === workspaceId);
      const shown = { ...ticket, workspace: workspace ? { id: workspace.id, name: workspace.name } : null };
      if (showList) setTickets((current) => [shown, ...(current ?? []).filter((item) => item.id !== ticket.id)]);
      resetForm();
      setRequestKey(newIdempotencyKey());
      setConflict(false);
      setNotice(
        direct
          ? `Incident ${ticket.id} sent straight to System Administrators. Follow it under My tickets.`
          : mode === "report"
            ? `Ticket ${ticket.id} sent to IT Support. Follow it under My tickets.`
            : `Ticket ${ticket.id} sent. Support will reply here.`
      );
    } catch (err) {
      if (err.code === "IDEMPOTENCY_CONFLICT") {
        // Keep the form; the user decides whether this is a new incident.
        setConflict(true);
        setFormError("An earlier submission already used this request with different details.");
      } else {
        setFormError(err.message);
      }
    } finally {
      setBusy(false);
    }
  }

  const issueOptions = direct ? TECHNICAL_INCIDENT_TYPES : TICKET_ISSUE_TYPES;

  const list = (
    <section className="panel" aria-labelledby="tickets-heading">
      <div className="panel-head">
        <div>
          <h2 id="tickets-heading">{mode === "tickets" ? "Tickets you've raised" : "Your tickets"}</h2>
          {mode === "tickets" && <p>Open one to see where it is now and how it was resolved.</p>}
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
            {mode === "tickets" ? "Incidents you report appear here." : "Use the form to tell support what went wrong."}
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
  );

  const form = (
    <section className={`panel${mode === "all" ? " split-side" : ""}`} aria-labelledby="new-ticket-heading">
      <div className="panel-head">
        <div>
          <h2 id="new-ticket-heading">{mode === "report" ? "Report an incident" : "New ticket"}</h2>
          <p>Include the job number if it's about a scan.</p>
        </div>
      </div>
      <form className="panel-body form-stack" onSubmit={handleSubmit} noValidate>
        {mode === "report" && (
          <fieldset className="route-choice">
            <legend>Send it to</legend>
            <label className={`choice${route === "support" ? " is-selected" : ""}`}>
              <input type="radio" name={routeName} checked={route === "support"} onChange={() => chooseRoute("support")} />
              <span className="choice-text">
                <strong>Submit to IT Support</strong>
                <small>Ordinary issues. Support triages it and may escalate it.</small>
              </span>
            </label>
            <label className={`choice${route === "admin" ? " is-selected" : ""}`}>
              <input type="radio" name={routeName} checked={route === "admin"} onChange={() => chooseRoute("admin")} />
              <span className="choice-text">
                <strong>Escalate to System Administrator</strong>
                <small>Administrative or critical technical incidents. Needs a justification.</small>
              </span>
            </label>
          </fieldset>
        )}
        {direct && (
          <p className="route-destination">
            Destination: <strong>System Administrators</strong>
          </p>
        )}
        <div className="field">
          <label htmlFor={issueId}>{direct ? "Technical issue category" : "What is it about?"}</label>
          <select id={issueId} value={issueType} onChange={(event) => setIssueType(event.target.value)}>
            {Object.entries(issueOptions).map(([value, label]) => (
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
          <textarea id={descriptionId} rows={6} maxLength={4000} value={description} onChange={(event) => setDescription(event.target.value)} />
        </div>
        {direct && (
          <div className="field">
            <label htmlFor={noteId}>Why it needs a System Administrator</label>
            <textarea
              id={noteId}
              rows={3}
              maxLength={2000}
              placeholder="For example: restoring the worker requires administrator access."
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
            <p className="field-hint">{note.length} / 2000</p>
          </div>
        )}
        {formError && (
          <p className="field-error" role="alert">
            {formError}
          </p>
        )}
        {conflict && (
          <div className="button-row">
            <button
              type="button"
              className="button button-secondary"
              onClick={() => {
                setRequestKey(newIdempotencyKey());
                setConflict(false);
                setFormError("");
              }}
            >
              It's a new incident: prepare a new submission
            </button>
          </div>
        )}
        {notice && (
          <p className="banner banner-ok" role="status">
            {notice}
          </p>
        )}
        <button type="submit" className="button button-primary" disabled={busy || conflict}>
          {busy ? "Sending…" : direct ? "Escalate to System Administrator" : mode === "report" ? "Submit to IT Support" : "Send ticket"}
        </button>
      </form>
    </section>
  );

  const header = {
    all: { title: "Support", intro: "Report a problem with an upload, a scan or your account. You can follow each ticket here." },
    report: {
      title: "Report incident",
      intro:
        "Send ordinary issues to IT Support, or escalate an administrative or critical technical incident straight to System Administrators.",
    },
    tickets: { title: "My tickets", intro: "Tickets and incidents you've raised, where each one is now, and how it was resolved." },
  }[mode];

  return (
    <div className="page">
      <PageHeader title={header.title}>{header.intro}</PageHeader>
      {showList && showForm ? (
        <div className="split">
          {list}
          {form}
        </div>
      ) : showForm ? (
        <div className="page-narrow">{form}</div>
      ) : (
        list
      )}
    </div>
  );
}

export function TicketItem({ ticket, open, onToggle, children }) {
  const escalation = escalationText(ticket);
  return (
    <li className={`ticket${open ? " is-open" : ""}`}>
      <button type="button" className="ticket-summary" aria-expanded={open} onClick={onToggle}>
        <span className="ticket-main">
          <strong>{ticket.subject}</strong>
          <small>
            Ticket {ticket.id}, opened {dateTime.format(new Date(ticket.createdAt))}
          </small>
          <small className="block text-xs text-muted">
            {ticketIssueLabel(ticket.issueType)}
            {ticket.workspace?.name ? ` · ${ticket.workspace.name}` : ""}
            {ticket.escalatedToRole ? " · escalated" : ""}
          </small>
        </span>
        <span className="flex flex-wrap items-center justify-end gap-1.5">
          {ticket.severity && (
            <span className={`pill tone-${TICKET_SEVERITIES[ticket.severity]?.tone ?? "neutral"}`}>
              {TICKET_SEVERITIES[ticket.severity]?.label ?? ticket.severity}
            </span>
          )}
          <TicketStatus status={ticket.status} />
          {/* T4-DEF-05: shows the row opens (details, and the support actions in the queue). */}
          <ChevronDown size={16} className="ticket-chevron" aria-hidden="true" />
        </span>
      </button>
      {open && (
        <div className="ticket-body">
          <p className="ticket-text">{ticket.description}</p>
          {escalation && (
            <p className="muted">
              {escalation}
              {ticket.escalatedAt ? `, ${dateTime.format(new Date(ticket.escalatedAt))}` : ""}.
            </p>
          )}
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

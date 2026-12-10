import { useEffect, useId, useState } from "react";

import { CircleAlert, LoaderCircle, Search, SearchX } from "lucide-react";

import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { listAdminUsers, updateAdminUser } from "../services/api";

// SRS FR-8.4 (UC-07 Manage User Accounts, Manage Access Control): a System
// Administrator finds any account and changes its internal role or status.
// The API refuses changes to your own account and keeps one active admin.

const ROLES = {
  USER: "SEO Specialist / Workspace Owner",
  SUPPORT: "Support Staff",
  ADMIN: "System Administrator",
  OPERATOR: "Platform Operator",
};
const STATUSES = {
  ACTIVE: { label: "Active", tone: "ok" },
  ARCHIVED: { label: "Archived", tone: "neutral" },
  SUSPENDED: { label: "Suspended", tone: "warn" },
  DELETED: { label: "Deleted", tone: "error" },
};
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

function AdminUsers({ account }) {
  const searchId = useId();
  const roleId = useId();
  const statusId = useId();
  const [draft, setDraft] = useState({ q: "", role: "", status: "" });
  const [filters, setFilters] = useState({ q: "", role: "", status: "" });
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let cancelled = false;
    listAdminUsers(filters)
      .then((next) => {
        if (!cancelled) {
          setData(next);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err);
      });
    return () => {
      cancelled = true;
    };
  }, [filters]);

  function handleSearch(event) {
    event.preventDefault();
    setData(null);
    setFilters({ ...draft, q: draft.q.trim() });
  }

  async function loadMore() {
    setLoadingMore(true);
    try {
      const next = await listAdminUsers({ ...filters, cursor: data.nextCursor });
      setData((current) => ({ ...next, users: [...current.users, ...next.users] }));
    } catch (err) {
      setError(err);
    } finally {
      setLoadingMore(false);
    }
  }

  function replaceUser(user) {
    setData((current) => ({ ...current, users: current.users.map((row) => (row.id === user.id ? { ...row, ...user } : row)) }));
  }

  const counts = data?.counts ?? {};

  return (
    <div className="page">
      <PageHeader title="Users and access">
        Every TraceLink account. Change an internal role, or suspend or archive an account; either signs it out at once.
        Deletion is the account holder's own action (Account page), so it isn't offered here; the Deleted count shows
        accounts their owners closed.
      </PageHeader>

      {data && (
        <div className="stat-row" aria-label="Accounts by status">
          {Object.entries(STATUSES).map(([key, meta]) => (
            <div key={key} className="stat">
              <span className="stat-label">{meta.label}</span>
              <span className="stat-value">{counts[key] ?? 0}</span>
              {key === "DELETED" && <span className="stat-note">closed by their owners</span>}
            </div>
          ))}
        </div>
      )}

      <section className="panel">
        <form className="inline-form" onSubmit={handleSearch} noValidate>
          <div className="field">
            <label htmlFor={searchId}>Name, email or account ID</label>
            <input id={searchId} type="search" autoComplete="off" value={draft.q} onChange={(event) => setDraft((current) => ({ ...current, q: event.target.value }))} />
          </div>
          <div className="field">
            <label htmlFor={roleId}>Role</label>
            <select id={roleId} value={draft.role} onChange={(event) => setDraft((current) => ({ ...current, role: event.target.value }))}>
              <option value="">Any role</option>
              {Object.entries(ROLES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor={statusId}>Status</label>
            <select id={statusId} value={draft.status} onChange={(event) => setDraft((current) => ({ ...current, status: event.target.value }))}>
              <option value="">Any status</option>
              {Object.entries(STATUSES).map(([value, meta]) => (
                <option key={value} value={value}>
                  {meta.label}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="button button-primary">
            <Search size={16} aria-hidden="true" />
            Search
          </button>
        </form>

        {error ? (
          <div className="panel-body">
            <EmptyState icon={CircleAlert} tone="error" title="Accounts couldn't be loaded">
              {error.status === 403 ? "This screen is for system administrators." : error.message}
            </EmptyState>
          </div>
        ) : !data ? (
          <div className="panel-body">
            <EmptyState icon={LoaderCircle} tone="loading" title="Loading accounts" />
          </div>
        ) : data.users.length === 0 ? (
          <div className="panel-body">
            <EmptyState icon={SearchX} title="No matching accounts">
              Try another name, email, role or status.
            </EmptyState>
          </div>
        ) : (
          <>
            <ul className="user-list">
              {data.users.map((user) => (
                <UserRow key={user.id} user={user} isSelf={user.id === account.id} onUpdated={replaceUser} />
              ))}
            </ul>
            {data.nextCursor && (
              <div className="panel-body">
                <button type="button" className="button button-secondary" onClick={loadMore} disabled={loadingMore}>
                  {loadingMore ? "Loading…" : "Show more accounts"}
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function UserRow({ user, isSelf, onUpdated }) {
  const roleId = useId();
  const statusId = useId();
  const [role, setRole] = useState(user.internalRole);
  const [status, setStatus] = useState(user.accountStatus);
  const passwordId = useId();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const deleted = user.accountStatus === "DELETED";
  const changed = role !== user.internalRole || status !== user.accountStatus;
  const meta = STATUSES[user.accountStatus] ?? { label: user.accountStatus, tone: "neutral" };

  // D-02: every role or status change is confirmed with the administrator's
  // own password, and ends the target account's sessions.
  async function save() {
    if (!changed) {
      setMessage({ tone: "error", text: "Choose a different role or status first." });
      return;
    }
    if (!password) {
      setMessage({ tone: "error", text: "Enter your own password to confirm this change." });
      return;
    }
    const fields = {};
    if (role !== user.internalRole) fields.internalRole = role;
    if (status !== user.accountStatus) fields.accountStatus = status;
    setBusy(true);
    setMessage(null);
    try {
      const updated = await updateAdminUser(user.id, fields, password);
      onUpdated(updated);
      setPassword("");
      setMessage({ tone: "ok", text: "Saved. Their existing sessions were ended, so they sign in again." });
    } catch (err) {
      // A wrong password keeps the choices so the admin can retry.
      if (err.status !== 401) {
        setRole(user.internalRole);
        setStatus(user.accountStatus);
      }
      setPassword("");
      const hints = {
        LAST_ACTIVE_ADMIN: "This is the only active system administrator. Give another account that role first.",
        ADMIN_REAUTHENTICATION_REQUIRED: "Your administrator session needs confirming again. Sign out and back in, then retry.",
        ACTIVE_SCAN: "This account has a scan running. Wait for it to finish first.",
        ACTIVE_SUPPORT_ASSIGNMENT: "This account still has open support tickets. Reassign them first.",
        TRANSFER_OWNERSHIP_REQUIRED: "This account owns workspaces that other people still use. Ownership must be transferred first.",
        ACCOUNT_DELETED: "This account was deleted and can't be changed.",
      };
      setMessage({ tone: "error", text: hints[err.code] ?? err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="user-row">
      <div className="user-main">
        <strong>{user.fullName}</strong>
        <span className="muted">{user.email}</span>
        <span className="user-meta">
          Account {user.id} · joined {dateFormat.format(new Date(user.createdAt))} · {user.workspaces} workspace
          {user.workspaces === 1 ? "" : "s"}
          {isSelf && " · you"}
        </span>
      </div>
      <span className={`pill tone-${meta.tone}`}>{meta.label}</span>
      {deleted ? (
        <p className="muted user-locked">Closed by its owner. Deleted accounts are kept as de-identified records and can't be changed or restored.</p>
      ) : isSelf ? (
        <p className="muted user-locked">Another administrator must change your own role or status.</p>
      ) : (
        <div className="user-controls">
          <div className="field">
            <label htmlFor={roleId}>Internal role</label>
            <select id={roleId} value={role} onChange={(event) => setRole(event.target.value)} disabled={busy}>
              {Object.entries(ROLES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor={statusId}>Status</label>
            <select id={statusId} value={status} onChange={(event) => setStatus(event.target.value)} disabled={busy}>
              {["ACTIVE", "SUSPENDED", "ARCHIVED"].map((value) => (
                <option key={value} value={value}>
                  {STATUSES[value].label}
                </option>
              ))}
            </select>
          </div>
          {changed && (
            <div className="field">
              <label htmlFor={passwordId}>Your password</label>
              <input
                id={passwordId}
                type="password"
                autoComplete="current-password"
                maxLength={128}
                value={password}
                disabled={busy}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
          )}
          <button type="button" className="button button-secondary" onClick={save} disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      )}
      {message && (
        <p className={message.tone === "ok" ? "banner banner-ok user-message" : "field-error user-message"} role={message.tone === "ok" ? "status" : "alert"}>
          {message.text}
        </p>
      )}
    </li>
  );
}

export default AdminUsers;

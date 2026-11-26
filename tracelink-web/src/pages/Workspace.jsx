import { useEffect, useId, useState } from "react";

import { Check, Copy, Plus, Users } from "lucide-react";


import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import {
  acceptInvitation,
  addWorkspaceMember,
  createInvitation,
  createWorkspace,
  listWorkspaceMembers,
  removeWorkspaceMember,
  revokeInvitation,
  updateWorkspaceMember,
} from "../services/api";
import { WORKSPACE_ROLES } from "../lib/status";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

function parseAccountId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function Workspace({ account, workspaces, loadError, activeWorkspace, onSelectWorkspace, onRefresh }) {
  const ownedWorkspaces = workspaces.filter((workspace) => workspace.role === "OWNER");
  const managedWorkspaces = workspaces.filter((workspace) => ["OWNER", "ADMIN"].includes(workspace.role));

  return (
    <div className="page">
      <PageHeader title="Workspaces">
        Share scans with your team. Everyone in a workspace can open and export the scans saved to it.
      </PageHeader>

      {loadError && (
        <p className="banner banner-error" role="alert">
          {loadError}
        </p>
      )}

      <div className="split">
        <div className="split-main">
          <WorkspaceList
            workspaces={workspaces}
            activeWorkspace={activeWorkspace}
            onSelectWorkspace={onSelectWorkspace}
            onRefresh={onRefresh}
          />
          <InvitationPanel ownedWorkspaces={ownedWorkspaces} accountId={account.id} />
          <MemberRoster managedWorkspaces={managedWorkspaces} accountId={account.id} />
        </div>

        <aside className="split-side">
          <AcceptInvitation onAccepted={onRefresh} />
          <AccountIdCard accountId={account.id} />
          <section className="panel" aria-labelledby="roles-heading">
            <div className="panel-head">
              <div>
                <h2 id="roles-heading">Roles</h2>
              </div>
            </div>
            <dl className="role-list">
              <div>
                <dt>Owner</dt>
                <dd>Created the workspace. Adds and removes members and changes their roles.</dd>
              </div>
              <div>
                <dt>Admin</dt>
                <dd>Uploads, opens and exports the workspace's scans. Views the member list and assigns results for review.</dd>
              </div>
              <div>
                <dt>Member</dt>
                <dd>Uploads, opens and exports the workspace's scans.</dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}

function WorkspaceList({ workspaces, activeWorkspace, onSelectWorkspace, onRefresh }) {
  const nameId = useId();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleCreate(event) {
    event.preventDefault();
    if (!name.trim()) {
      setError("Enter a name for the workspace.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const workspace = await createWorkspace(name.trim());
      await onRefresh();
      onSelectWorkspace(workspace.id);
      setName("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="list-heading">
      <div className="panel-head">
        <div>
          <h2 id="list-heading">Your workspaces</h2>
          <p>The workspace you use decides where new scans are saved.</p>
        </div>
      </div>

      <form className="inline-form" onSubmit={handleCreate} noValidate>
        <div className="field field-grow">
          <label htmlFor={nameId}>New workspace name</label>
          <input
            id={nameId}
            type="text"
            maxLength={150}
            placeholder="e.g. Client SEO team"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <button type="submit" className="button button-primary" disabled={busy}>
          <Plus size={16} aria-hidden="true" />
          {busy ? "Creating…" : "Create workspace"}
        </button>
        {error && (
          <p className="field-error inline-form-error" role="alert">
            {error}
          </p>
        )}
      </form>

      {workspaces.length === 0 ? (
        <div className="panel-body">
          <EmptyState icon={Users} title="You're not in a workspace yet">
            Create one above, or give your account ID to a workspace owner so they can add you.
          </EmptyState>
        </div>
      ) : (
        <div className="table-scroll table-flush">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Your role</th>
                <th scope="col">Created</th>
                <th scope="col">
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {workspaces.map((workspace) => {
                const inUse = activeWorkspace?.id === workspace.id;
                return (
                  <tr key={workspace.id}>
                    <td>
                      <strong>{workspace.name}</strong>
                    </td>
                    <td>
                      <span className={`pill role-${workspace.role.toLowerCase()}`}>
                        {WORKSPACE_ROLES[workspace.role] ?? workspace.role}
                      </span>
                    </td>
                    <td className="col-time">{dateFormat.format(new Date(workspace.createdAt))}</td>
                    <td className="col-action">
                      {inUse ? (
                        <span className="in-use">
                          <Check size={15} aria-hidden="true" />
                          In use
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="button button-secondary button-small"
                          onClick={() => onSelectWorkspace(workspace.id)}
                        >
                          Use this workspace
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
    </section>
  );
}

// Member directory for owners and admins (GET /workspaces/:id/members).
// Owners can also add members, change roles and remove members; admins only
// view the roster. Members can't read the directory, so they see a note.
function MemberRoster({ managedWorkspaces, accountId }) {
  const workspaceFieldId = useId();
  const accountFieldId = useId();
  const roleFieldId = useId();

  const [workspaceId, setWorkspaceId] = useState("");
  const [roster, setRoster] = useState({ key: null, members: null, error: null });
  const [reload, setReload] = useState(0);
  const [addId, setAddId] = useState("");
  const [addRole, setAddRole] = useState("MEMBER");
  const [busy, setBusy] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(null);
  const [message, setMessage] = useState(null);

  const selected =
    managedWorkspaces.find((workspace) => workspace.id === Number(workspaceId)) ?? managedWorkspaces[0] ?? null;
  const selectedId = selected?.id ?? null;
  const isOwner = selected?.role === "OWNER";
  const rosterKey = selectedId ? `${selectedId}:${reload}` : null;

  useEffect(() => {
    if (!selectedId) return undefined;
    let cancelled = false;
    listWorkspaceMembers(selectedId)
      .then((members) => {
        if (!cancelled) setRoster({ key: rosterKey, members, error: null });
      })
      .catch((err) => {
        if (!cancelled) setRoster({ key: rosterKey, members: null, error: err });
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, rosterKey]);

  if (!selected) {
    return (
      <section className="panel" aria-labelledby="members-heading">
        <div className="panel-head">
          <div>
            <h2 id="members-heading">Members</h2>
            <p>Workspace owners and admins can see who is in a workspace. Only the owner can add, change or remove members.</p>
          </div>
        </div>
      </section>
    );
  }

  const loading = roster.key !== rosterKey;
  const members = loading ? null : roster.members;
  const nameOf = (userId) => members?.find((member) => member.userId === userId)?.fullName ?? `Account ${userId}`;

  async function run(action, targetId, role) {
    if (targetId === accountId) {
      setMessage({ tone: "error", text: "That's your own account. The owner's membership can't be changed." });
      return;
    }
    setBusy(`${action}:${targetId}`);
    setMessage(null);
    try {
      if (action === "add") {
        await addWorkspaceMember(selected.id, targetId, role);
        setAddId("");
        setMessage({ tone: "ok", text: `Added account ${targetId} to ${selected.name} as ${WORKSPACE_ROLES[role]}.` });
      } else if (action === "update") {
        await updateWorkspaceMember(selected.id, targetId, role);
        setMessage({ tone: "ok", text: `${nameOf(targetId)} is now ${WORKSPACE_ROLES[role]} in ${selected.name}.` });
      } else {
        await removeWorkspaceMember(selected.id, targetId);
        setMessage({
          tone: "ok",
          text: `Removed ${nameOf(targetId)} from ${selected.name}. They can no longer open its scans or assignments.`,
        });
      }
      setReload((count) => count + 1);
    } catch (err) {
      setMessage({ tone: "error", text: err.message });
    } finally {
      setBusy("");
      setConfirmRemove(null);
    }
  }

  function handleAdd(event) {
    event.preventDefault();
    const targetId = parseAccountId(addId);
    if (!targetId) {
      setMessage({ tone: "error", text: "Enter the new member's account ID, a whole number such as 12." });
      return;
    }
    run("add", targetId, addRole);
  }

  return (
    <section className="panel" aria-labelledby="members-heading">
      <div className="panel-head">
        <div>
          <h2 id="members-heading">Members</h2>
          <p>
            {isOwner
              ? "Everyone in this workspace. You can change roles or remove members."
              : "Everyone in this workspace. Only the owner can add, change or remove members."}
          </p>
        </div>
        {managedWorkspaces.length > 1 && (
          <div className="field roster-workspace">
            <label htmlFor={workspaceFieldId}>Workspace</label>
            <select
              id={workspaceFieldId}
              value={selected.id}
              onChange={(event) => {
                setWorkspaceId(event.target.value);
                setMessage(null);
                setConfirmRemove(null);
              }}
            >
              {managedWorkspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>
                  {workspace.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {roster.error && !loading ? (
        <p className="banner banner-error member-message" role="alert">
          The member list couldn't be loaded. {roster.error.message}
        </p>
      ) : !members ? (
        <p className="panel-body muted" role="status">
          Loading members…
        </p>
      ) : (
        <div className="table-scroll table-flush">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Account ID</th>
                <th scope="col">Role</th>
                {isOwner && (
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {members.map((member) => {
                const self = member.userId === accountId;
                const rowBusy = busy === `remove:${member.userId}`;
                return (
                  <tr key={member.userId}>
                    <td>
                      <strong>{member.fullName}</strong>
                      {self && <span className="muted"> (you)</span>}
                    </td>
                    <td className="roster-id">{member.userId}</td>
                    <td>
                      {isOwner && member.role !== "OWNER" ? (
                        <select
                          className="role-select"
                          aria-label={`Role for ${member.fullName}`}
                          value={member.role}
                          disabled={Boolean(busy)}
                          onChange={(event) => run("update", member.userId, event.target.value)}
                        >
                          <option value="MEMBER">Member</option>
                          <option value="ADMIN">Admin</option>
                        </select>
                      ) : (
                        <span className={`pill role-${member.role.toLowerCase()}`}>
                          {WORKSPACE_ROLES[member.role] ?? member.role}
                        </span>
                      )}
                    </td>
                    {isOwner && (
                      <td className="col-action">
                        {member.role === "OWNER" ? null : confirmRemove === member.userId ? (
                          <span className="roster-confirm">
                            <button
                              type="button"
                              className="button button-danger button-small"
                              disabled={Boolean(busy)}
                              onClick={() => run("remove", member.userId)}
                            >
                              {rowBusy ? "Removing…" : "Remove"}
                            </button>
                            <button type="button" className="button button-ghost button-small" onClick={() => setConfirmRemove(null)}>
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="button button-ghost button-danger-text button-small"
                            disabled={Boolean(busy)}
                            onClick={() => setConfirmRemove(member.userId)}
                            aria-label={`Remove ${member.fullName}`}
                          >
                            Remove
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {isOwner && (
        <form className="inline-form roster-add" onSubmit={handleAdd} noValidate>
          <div className="field">
            <label htmlFor={accountFieldId}>Add by account ID</label>
            <input
              id={accountFieldId}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="e.g. 12"
              value={addId}
              onChange={(event) => setAddId(event.target.value.replace(/\D/g, ""))}
            />
          </div>
          <div className="field">
            <label htmlFor={roleFieldId}>Role</label>
            <select id={roleFieldId} value={addRole} onChange={(event) => setAddRole(event.target.value)}>
              <option value="MEMBER">Member</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>
          <button type="submit" className="button button-primary" disabled={Boolean(busy)}>
            {busy.startsWith("add:") ? "Adding…" : "Add member"}
          </button>
        </form>
      )}

      {message && (
        <p className={`banner banner-${message.tone} member-message`} role={message.tone === "error" ? "alert" : "status"}>
          {message.text}
        </p>
      )}
    </section>
  );
}

const timeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function CopyButton({ text, label = "Copy" }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  return (
    <button type="button" className="button button-secondary button-small" onClick={copy}>
      {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
      {copied ? "Copied" : label}
    </button>
  );
}

// Owners invite an existing account; the invitee pastes the code to join.
// The API has no invitation list, so codes issued here are kept for this visit.
function InvitationPanel({ ownedWorkspaces, accountId }) {
  const workspaceFieldId = useId();
  const inviteeFieldId = useId();
  const [workspaceId, setWorkspaceId] = useState("");
  const [inviteeId, setInviteeId] = useState("");
  const [issued, setIssued] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (ownedWorkspaces.length === 0) return null;
  const selected = ownedWorkspaces.find((w) => w.id === Number(workspaceId)) ?? ownedWorkspaces[0];

  async function handleInvite(event) {
    event.preventDefault();
    const id = Number(inviteeId);
    if (!Number.isInteger(id) || id <= 0) return setError("Enter the account ID of the person you're inviting.");
    if (id === accountId) return setError("You're already the owner of this workspace.");

    setBusy(true);
    setError("");
    try {
      const { invitation, token } = await createInvitation(selected.id, id);
      setIssued((current) => [{ ...invitation, token, workspaceName: selected.name, status: "pending" }, ...current]);
      setInviteeId("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke(invite) {
    try {
      await revokeInvitation(invite.workspaceId, invite.id);
      setIssued((current) =>
        current.map((item) => (item.id === invite.id ? { ...item, status: "revoked", error: null } : item))
      );
    } catch (err) {
      // Keep it pending so the code and the Revoke button stay available to retry.
      setIssued((current) =>
        current.map((item) => (item.id === invite.id ? { ...item, error: `Couldn't revoke: ${err.message}` } : item))
      );
    }
  }

  return (
    <section className="panel" aria-labelledby="invite-heading">
      <div className="panel-head">
        <div>
          <h2 id="invite-heading">Invite a member</h2>
          <p>Creates a one-time code for one account. It expires after 24 hours. Email delivery isn't available yet, so send the code yourself.</p>
        </div>
      </div>
      <form className="inline-form" onSubmit={handleInvite} noValidate>
        <div className="field">
          <label htmlFor={workspaceFieldId}>Workspace</label>
          <select id={workspaceFieldId} value={selected.id} onChange={(event) => setWorkspaceId(event.target.value)}>
            {ownedWorkspaces.map((workspace) => (
              <option key={workspace.id} value={workspace.id}>
                {workspace.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={inviteeFieldId}>Their account ID</label>
          <input
            id={inviteeFieldId}
            type="text"
            inputMode="numeric"
            placeholder="e.g. 12"
            value={inviteeId}
            onChange={(event) => setInviteeId(event.target.value.replace(/\D/g, ""))}
          />
        </div>
        <button type="submit" className="button button-primary" disabled={busy}>
          {busy ? "Creating…" : "Create invitation"}
        </button>
        {error && (
          <p className="field-error inline-form-error" role="alert">
            {error}
          </p>
        )}
      </form>

      {issued.length > 0 && (
        <ul className="invite-list">
          {issued.map((invite) => (
            <li key={invite.id} className={`invite invite-${invite.status}`}>
              <div className="invite-head">
                <strong>
                  Account {invite.inviteeId} to {invite.workspaceName}
                </strong>
                <span className={`pill tone-${invite.status === "pending" ? "pending" : "neutral"}`}>
                  {invite.status === "pending" ? `Expires ${timeFormat.format(new Date(invite.expiresAt))}` : "Revoked"}
                </span>
              </div>
              {invite.status === "pending" && (
                <>
                  <div className="token-box">
                    <code>{invite.token}</code>
                    <CopyButton text={invite.token} label="Copy code" />
                  </div>
                  <button type="button" className="button button-ghost button-danger-text button-small" onClick={() => handleRevoke(invite)}>
                    Revoke invitation
                  </button>
                </>
              )}
              {invite.error && (
                <p className="field-error" role="alert">
                  {invite.error}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AcceptInvitation({ onAccepted }) {
  const codeId = useId();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!/^[A-Za-z0-9_-]{43}$/.test(code.trim())) {
      setMessage({ tone: "error", text: "Paste the full 43-character code you were sent." });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await acceptInvitation(code.trim());
      await onAccepted();
      setCode("");
      setMessage({ tone: "ok", text: "You've joined the workspace. It's now in your workspace list." });
    } catch (err) {
      setMessage({
        tone: "error",
        text: err.status === 404 ? "This code is expired, revoked, or was issued to a different account." : err.message,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="accept-heading">
      <div className="panel-head">
        <div>
          <h2 id="accept-heading">Join with a code</h2>
          <p>Paste the invitation code a workspace owner sent you.</p>
        </div>
      </div>
      <form className="panel-body form-stack" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor={codeId}>Invitation code</label>
          <input id={codeId} type="text" autoComplete="off" spellCheck={false} value={code} onChange={(event) => setCode(event.target.value)} />
        </div>
        {message && (
          <p className={message.tone === "ok" ? "banner banner-ok" : "field-error"} role={message.tone === "ok" ? "status" : "alert"}>
            {message.text}
          </p>
        )}
        <div>
          <button type="submit" className="button button-primary" disabled={busy || !code.trim()}>
            {busy ? "Joining…" : "Join workspace"}
          </button>
        </div>
      </form>
    </section>
  );
}

function AccountIdCard({ accountId }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(String(accountId));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="panel account-id" aria-labelledby="account-id-heading">
      <div className="panel-head">
        <div>
          <h2 id="account-id-heading">Your account ID</h2>
          <p>Give this to a workspace owner so they can add you.</p>
        </div>
      </div>
      <div className="panel-body account-id-body">
        <span className="account-id-value">{accountId}</span>
        <button type="button" className="button button-secondary button-small" onClick={copy}>
          {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </section>
  );
}

export default Workspace;

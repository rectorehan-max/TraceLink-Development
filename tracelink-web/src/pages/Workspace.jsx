import { useId, useState } from "react";

import { Check, Copy, Plus, Users } from "lucide-react";


import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import {
  acceptInvitation,
  addWorkspaceMember,
  createInvitation,
  createWorkspace,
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
          <MemberManager ownedWorkspaces={ownedWorkspaces} accountId={account.id} />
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
                <dd>Uploads, opens and exports the workspace's scans.</dd>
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

function MemberManager({ ownedWorkspaces, accountId }) {
  const workspaceFieldId = useId();
  const accountFieldId = useId();
  const roleFieldId = useId();

  const [workspaceId, setWorkspaceId] = useState("");
  const [memberId, setMemberId] = useState("");
  const [role, setRole] = useState("MEMBER");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState(null);

  const selectedId = Number(workspaceId) || ownedWorkspaces[0]?.id;
  const selected = ownedWorkspaces.find((workspace) => workspace.id === selectedId);

  if (ownedWorkspaces.length === 0) {
    return (
      <section className="panel" aria-labelledby="members-heading">
        <div className="panel-head">
          <div>
            <h2 id="members-heading">Members</h2>
            <p>Only a workspace's owner can add, change or remove members.</p>
          </div>
        </div>
      </section>
    );
  }

  async function run(action) {
    const targetId = parseAccountId(memberId);
    if (!targetId) {
      setMessage({ tone: "error", text: "Enter the member's account ID, a whole number such as 12." });
      return;
    }
    if (targetId === accountId) {
      setMessage({ tone: "error", text: "That's your own account. The owner's membership can't be changed." });
      return;
    }

    setBusy(action);
    setMessage(null);
    try {
      if (action === "add") {
        await addWorkspaceMember(selected.id, targetId, role);
        setMessage({ tone: "ok", text: `Added account ${targetId} to ${selected.name} as ${WORKSPACE_ROLES[role]}.` });
      } else if (action === "update") {
        await updateWorkspaceMember(selected.id, targetId, role);
        setMessage({ tone: "ok", text: `Account ${targetId} is now ${WORKSPACE_ROLES[role]} in ${selected.name}.` });
      } else {
        await removeWorkspaceMember(selected.id, targetId);
        setMessage({ tone: "ok", text: `Removed account ${targetId} from ${selected.name}. They can no longer open its scans.` });
      }
      setMemberId("");
    } catch (err) {
      setMessage({ tone: "error", text: err.message });
    } finally {
      setBusy("");
      setConfirmRemove(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="members-heading">
      <div className="panel-head">
        <div>
          <h2 id="members-heading">Members</h2>
          <p>Add teammates by their account ID. They can find it on this page.</p>
        </div>
      </div>

      <form className="member-form" onSubmit={(event) => event.preventDefault()} noValidate>
        <div className="field">
          <label htmlFor={workspaceFieldId}>Workspace</label>
          <select id={workspaceFieldId} value={selected?.id ?? ""} onChange={(event) => setWorkspaceId(event.target.value)}>
            {ownedWorkspaces.map((workspace) => (
              <option key={workspace.id} value={workspace.id}>
                {workspace.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={accountFieldId}>Account ID</label>
          <input
            id={accountFieldId}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder="e.g. 12"
            value={memberId}
            onChange={(event) => {
              setMemberId(event.target.value.replace(/\D/g, ""));
              setConfirmRemove(false);
            }}
          />
        </div>
        <div className="field">
          <label htmlFor={roleFieldId}>Role</label>
          <select id={roleFieldId} value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="MEMBER">Member</option>
            <option value="ADMIN">Admin</option>
          </select>
        </div>

        <div className="member-actions">
          <button type="button" className="button button-primary" disabled={Boolean(busy)} onClick={() => run("add")}>
            {busy === "add" ? "Adding…" : "Add member"}
          </button>
          <button type="button" className="button button-secondary" disabled={Boolean(busy)} onClick={() => run("update")}>
            {busy === "update" ? "Saving…" : "Change role"}
          </button>
          {confirmRemove ? (
            <>
              <button type="button" className="button button-danger" disabled={Boolean(busy)} onClick={() => run("remove")}>
                {busy === "remove" ? "Removing…" : `Remove account ${memberId || "?"}`}
              </button>
              <button type="button" className="button button-ghost" onClick={() => setConfirmRemove(false)}>
                Cancel
              </button>
            </>
          ) : (
            <button
              type="button"
              className="button button-ghost button-danger-text"
              disabled={Boolean(busy)}
              onClick={() => setConfirmRemove(true)}
            >
              Remove member
            </button>
          )}
        </div>
      </form>

      {message && (
        <p className={`banner banner-${message.tone} member-message`} role={message.tone === "error" ? "alert" : "status"}>
          {message.text}
        </p>
      )}
      <p className="panel-note member-note">
        A member list isn't available from the API yet, so changes are made by account ID.
      </p>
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

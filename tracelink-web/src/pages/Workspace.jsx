import { useEffect, useId, useState } from "react";

import { Archive, ArchiveRestore, ArrowRightLeft, Check, Copy, Plus, Settings2, SlidersHorizontal, Trash2, Users } from "lucide-react";


import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import {
  acceptInvitation,
  addWorkspaceMember,
  archiveWorkspace,
  createInvitation,
  createWorkspace,
  deleteWorkspace,
  listWorkspaceMembers,
  removeWorkspaceMember,
  restoreWorkspace,
  revokeInvitation,
  transferWorkspace,
  updateWorkspace,
  updateWorkspaceMember,
} from "../services/api";
import { WORKSPACE_ROLES } from "../lib/status";
import { readInviteCode } from "../lib/route";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

// Workspace names: stricter than the API's 1-150 characters so lists stay
// readable and names can't be confused with each other.
const NAME_MIN = 3;
const NAME_MAX = 60;

function tidyName(value) {
  return value.trim().replace(/\s+/g, " ");
}

function workspaceNameError(value, workspaces) {
  const name = tidyName(value);
  if (!name) return "Enter a name for the workspace.";
  if (name.length < NAME_MIN || name.length > NAME_MAX) return `Use ${NAME_MIN} to ${NAME_MAX} characters.`;
  if (!/^[\p{L}\p{N}]/u.test(name)) return "Start the name with a letter or a number.";
  if (!/^[\p{L}\p{N} &'().,_-]+$/u.test(name)) return "Use letters, numbers, spaces and & ' ( ) . , _ - only.";
  if (workspaces.some((workspace) => workspace.name.toLowerCase() === name.toLowerCase())) {
    return "You already have a workspace with this name. Choose a different one.";
  }
  return "";
}

function parseAccountId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function Workspace({ account, workspaces, loadError, activeWorkspace, onSelectWorkspace, onRefresh }) {
  const ownedWorkspaces = workspaces.filter((workspace) => workspace.role === "OWNER");
  const managedWorkspaces = workspaces.filter((workspace) => ["OWNER", "ADMIN"].includes(workspace.role));
  const [rosterId, setRosterId] = useState("");
  const [settingsId, setSettingsId] = useState("");

  function manage(workspaceId) {
    setRosterId(String(workspaceId));
    requestAnimationFrame(() =>
      document.getElementById("members-heading")?.scrollIntoView({ behavior: "smooth", block: "start" })
    );
  }

  function openSettings(workspaceId) {
    setSettingsId(String(workspaceId));
    requestAnimationFrame(() =>
      document.getElementById("settings-heading")?.scrollIntoView({ behavior: "smooth", block: "start" })
    );
  }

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
            onManage={manage}
            onSettings={openSettings}
          />
          <WorkspaceSettings
            ownedWorkspaces={ownedWorkspaces}
            allWorkspaces={workspaces}
            accountId={account.id}
            workspaceId={settingsId}
            onWorkspaceChange={setSettingsId}
            activeWorkspace={activeWorkspace}
            onSelectWorkspace={onSelectWorkspace}
            onRefresh={onRefresh}
          />
          <InvitationPanel ownedWorkspaces={ownedWorkspaces.filter((workspace) => workspace.status !== "ARCHIVED")} accountId={account.id} />
          <MemberRoster
            managedWorkspaces={managedWorkspaces}
            accountId={account.id}
            workspaceId={rosterId}
            onWorkspaceChange={setRosterId}
          />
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
                <dd>
                  Manages members and roles, edits the workspace's details, archives or deletes it, and can hand ownership to
                  another member.
                </dd>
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

function WorkspaceList({ workspaces, activeWorkspace, onSelectWorkspace, onRefresh, onManage, onSettings }) {
  const nameId = useId();
  const hintId = useId();
  const descriptionId = useId();
  const teamId = useId();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [teamName, setTeamName] = useState("");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [counts, setCounts] = useState({});

  const owned = workspaces.filter((workspace) => workspace.role === "OWNER");
  const shared = workspaces.filter((workspace) => workspace.role !== "OWNER");
  const managedKey = workspaces
    .filter((workspace) => ["OWNER", "ADMIN"].includes(workspace.role))
    .map((workspace) => workspace.id)
    .join(",");

  // Member counts for workspaces this account manages (members can't read the list).
  useEffect(() => {
    if (!managedKey) return undefined;
    let cancelled = false;
    Promise.all(
      managedKey.split(",").map((id) =>
        listWorkspaceMembers(Number(id))
          .then((members) => [id, members.length])
          .catch(() => [id, null])
      )
    ).then((entries) => {
      if (!cancelled) setCounts(Object.fromEntries(entries));
    });
    return () => {
      cancelled = true;
    };
  }, [managedKey]);

  const liveError = touched ? workspaceNameError(name, workspaces) : "";

  async function handleCreate(event) {
    event.preventDefault();
    setTouched(true);
    const problem = workspaceNameError(name, workspaces);
    if (problem) {
      setError("");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const workspace = await createWorkspace(tidyName(name), { description: description.trim(), teamName: teamName.trim() });
      await onRefresh();
      onSelectWorkspace(workspace.id);
      setName("");
      setDescription("");
      setTeamName("");
      setTouched(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function renderTable(list, caption) {
    return (
      <div className="workspace-group">
        <h3 className="workspace-group-title">
          {caption} <span className="muted">({list.length})</span>
        </h3>
        <div className="table-scroll table-flush">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Your role</th>
                <th scope="col">Members</th>
                <th scope="col">Created</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map((workspace) => {
                const inUse = activeWorkspace?.id === workspace.id;
                const manages = ["OWNER", "ADMIN"].includes(workspace.role);
                const count = counts[String(workspace.id)];
                return (
                  <tr key={workspace.id}>
                    <td>
                      <strong>{workspace.name}</strong>
                      {workspace.status === "ARCHIVED" && <span className="pill tone-neutral workspace-archived">Archived</span>}
                      {(workspace.teamName || workspace.description) && (
                        <span className="workspace-sub muted">
                          {[workspace.teamName, workspace.description].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </td>
                    <td>
                      <span className={`pill role-${workspace.role.toLowerCase()}`}>
                        {WORKSPACE_ROLES[workspace.role] ?? workspace.role}
                      </span>
                    </td>
                    <td className="workspace-count">{manages ? (count ?? "…") : <span className="muted">—</span>}</td>
                    <td className="col-time">{dateFormat.format(new Date(workspace.createdAt))}</td>
                    <td className="col-action">
                      <span className="workspace-actions">
                        {workspace.role === "OWNER" && (
                          <button type="button" className="button button-ghost button-small" onClick={() => onSettings(workspace.id)}>
                            <SlidersHorizontal size={14} aria-hidden="true" />
                            Settings
                          </button>
                        )}
                        {manages && (
                          <button type="button" className="button button-ghost button-small" onClick={() => onManage(workspace.id)}>
                            <Settings2 size={14} aria-hidden="true" />
                            Manage members
                          </button>
                        )}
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
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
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
            maxLength={NAME_MAX}
            placeholder="e.g. Client SEO team"
            value={name}
            aria-invalid={Boolean(liveError)}
            aria-describedby={hintId}
            onBlur={() => name && setTouched(true)}
            onChange={(event) => setName(event.target.value)}
          />
          <p id={hintId} className={liveError ? "field-error" : "field-hint"} role={liveError ? "alert" : undefined}>
            {liveError || `${NAME_MIN} to ${NAME_MAX} characters, starting with a letter or number. Must differ from your other workspaces.`}
          </p>
        </div>
        <div className="field">
          <label htmlFor={teamId}>
            Team name <span className="muted">(optional)</span>
          </label>
          <input id={teamId} type="text" maxLength={150} placeholder="e.g. Marketing" value={teamName} onChange={(event) => setTeamName(event.target.value)} />
        </div>
        <div className="field field-grow">
          <label htmlFor={descriptionId}>
            Description <span className="muted">(optional)</span>
          </label>
          <input id={descriptionId} type="text" maxLength={1000} placeholder="What this workspace is for" value={description} onChange={(event) => setDescription(event.target.value)} />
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
        <div className="workspace-groups">
          {owned.length > 0 && renderTable(owned, "Owned by you")}
          {shared.length > 0 && renderTable(shared, "Shared with you")}
        </div>
      )}
    </section>
  );
}

// Member directory for owners and admins (GET /workspaces/:id/members).
// Owners can also add members, change roles and remove members; admins only
// view the roster. Members can't read the directory, so they see a note.
function MemberRoster({ managedWorkspaces, accountId, workspaceId, onWorkspaceChange }) {
  const workspaceFieldId = useId();
  const accountFieldId = useId();
  const roleFieldId = useId();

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
                onWorkspaceChange(event.target.value);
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

// The Clipboard API is missing on plain-http addresses other than localhost and
// can be refused by the browser, so fall back to the older copy command.
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

// Always answers the click: "Copied", or a message to copy by hand.
function CopyButton({ text, label = "Copy" }) {
  const [state, setState] = useState("idle");
  async function copy() {
    setState((await copyText(String(text))) ? "copied" : "failed");
    setTimeout(() => setState("idle"), 2500);
  }
  return (
    <>
      <button type="button" className="button button-secondary button-small" onClick={copy}>
        {state === "copied" ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
        {state === "copied" ? "Copied" : label}
      </button>
      <span className="sr-only" role="status">
        {state === "copied" ? "Copied to the clipboard." : ""}
      </span>
      {state === "failed" && (
        <span className="field-error" role="alert">
          Couldn't copy. Select the text and press Ctrl+C.
        </span>
      )}
    </>
  );
}

// SRS FR-2.3, FR-2.4, FR-2.6: the owner edits details, archives or restores,
// hands ownership to an active member, or deletes the workspace once alone.
function WorkspaceSettings({ ownedWorkspaces, allWorkspaces, accountId, workspaceId, onWorkspaceChange, activeWorkspace, onSelectWorkspace, onRefresh }) {
  const pickerId = useId();
  const selected = ownedWorkspaces.find((workspace) => String(workspace.id) === workspaceId) ?? ownedWorkspaces[0];
  if (!selected) return null;
  return (
    <section className="panel" aria-labelledby="settings-heading">
      <div className="panel-head">
        <div>
          <h2 id="settings-heading">Workspace settings</h2>
          <p>Only the owner sees this. Archived workspaces stay readable but can't take new scans, members or invitations.</p>
        </div>
        {ownedWorkspaces.length > 1 && (
          <div className="field panel-head-field">
            <label htmlFor={pickerId}>Workspace</label>
            <select id={pickerId} value={selected.id} onChange={(event) => onWorkspaceChange(event.target.value)}>
              {ownedWorkspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>
                  {workspace.name}
                  {workspace.status === "ARCHIVED" ? " (archived)" : ""}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      <SettingsBody
        key={selected.id}
        workspace={selected}
        otherNames={allWorkspaces.filter((workspace) => workspace.id !== selected.id)}
        accountId={accountId}
        isActive={activeWorkspace?.id === selected.id}
        onSelectWorkspace={onSelectWorkspace}
        onRefresh={onRefresh}
      />
    </section>
  );
}

function SettingsBody({ workspace, otherNames, accountId, isActive, onSelectWorkspace, onRefresh }) {
  const nameId = useId();
  const teamId = useId();
  const descriptionId = useId();
  const transferId = useId();
  const deleteId = useId();
  const archived = workspace.status === "ARCHIVED";
  const [form, setForm] = useState({ name: workspace.name, teamName: workspace.teamName ?? "", description: workspace.description ?? "" });
  const [members, setMembers] = useState(null);
  const [newOwner, setNewOwner] = useState("");
  const [confirmName, setConfirmName] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState(null);

  useEffect(() => {
    let cancelled = false;
    listWorkspaceMembers(workspace.id)
      .then((list) => {
        if (!cancelled) setMembers(list.filter((member) => member.userId !== accountId));
      })
      .catch(() => {
        if (!cancelled) setMembers([]);
      });
    return () => {
      cancelled = true;
    };
  }, [workspace.id, accountId]);

  async function run(action, work, successText) {
    setBusy(action);
    setMessage(null);
    try {
      await work();
      await onRefresh();
      setMessage({ tone: "ok", text: successText });
    } catch (err) {
      setMessage({ tone: "error", text: err.message, action });
    } finally {
      setBusy("");
    }
  }

  function saveDetails(event) {
    event.preventDefault();
    const problem = workspaceNameError(form.name, otherNames);
    if (problem) return setMessage({ tone: "error", text: problem, action: "details" });
    const fields = {};
    if (tidyName(form.name) !== workspace.name) fields.name = tidyName(form.name);
    if (form.teamName.trim() !== (workspace.teamName ?? "")) fields.teamName = form.teamName.trim() || null;
    if (form.description.trim() !== (workspace.description ?? "")) fields.description = form.description.trim() || null;
    if (!Object.keys(fields).length) return setMessage({ tone: "error", text: "Change a detail first, then save.", action: "details" });
    return run("details", () => updateWorkspace(workspace.id, fields), "Details saved.");
  }

  function transfer() {
    const member = members?.find((entry) => String(entry.userId) === newOwner);
    if (!member) return setMessage({ tone: "error", text: "Choose the member who becomes the owner.", action: "transfer" });
    if (!window.confirm(`Make ${member.fullName} the owner of "${workspace.name}"? You'll stay in it as a member and lose owner controls.`)) return undefined;
    return run("transfer", () => transferWorkspace(workspace.id, member.userId), `${member.fullName} now owns this workspace. Both of you were notified.`);
  }

  function remove() {
    if (confirmName.trim() !== workspace.name) {
      return setMessage({ tone: "error", text: "Type the workspace name exactly as shown to delete it.", action: "delete" });
    }
    return run(
      "delete",
      async () => {
        await deleteWorkspace(workspace.id, confirmName.trim());
        if (isActive) onSelectWorkspace(null);
      },
      "Workspace deleted."
    );
  }

  const note = (action) =>
    message && (message.action === action || (!message.action && action === "status")) ? (
      <p className={message.tone === "ok" ? "banner banner-ok" : "field-error"} role={message.tone === "ok" ? "status" : "alert"}>
        {message.text}
      </p>
    ) : null;

  return (
    <div className="panel-body form-stack settings-body">
      {message?.tone === "ok" && note(message.action ?? "status")}

      <form className="form-stack" onSubmit={saveDetails} noValidate>
        <h3 className="settings-title">Details</h3>
        <div className="settings-grid">
          <div className="field">
            <label htmlFor={nameId}>Name</label>
            <input id={nameId} type="text" maxLength={NAME_MAX} value={form.name} disabled={archived} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
          </div>
          <div className="field">
            <label htmlFor={teamId}>Team name</label>
            <input id={teamId} type="text" maxLength={150} value={form.teamName} disabled={archived} onChange={(event) => setForm((current) => ({ ...current, teamName: event.target.value }))} />
          </div>
        </div>
        <div className="field">
          <label htmlFor={descriptionId}>Description</label>
          <textarea id={descriptionId} rows={2} maxLength={1000} value={form.description} disabled={archived} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} />
        </div>
        {message?.tone === "error" && note("details")}
        <div>
          {archived ? (
            <p className="field-hint">Restore the workspace to edit its details.</p>
          ) : (
            <button type="submit" className="button button-primary" disabled={Boolean(busy)}>
              {busy === "details" ? "Saving…" : "Save details"}
            </button>
          )}
        </div>
      </form>

      <div className="settings-block">
        <h3 className="settings-title">{archived ? "Restore" : "Archive"}</h3>
        <p className="muted">
          {archived
            ? `Archived ${workspace.archivedAt ? dateFormat.format(new Date(workspace.archivedAt)) : ""}. Restoring lets members scan and invite again.`
            : "Archiving keeps every scan readable and exportable, but stops new scans, member changes and invitations. Pending invitations stop working."}
        </p>
        {message?.tone === "error" && note("status")}
        <div>
          {archived ? (
            <button type="button" className="button button-secondary" disabled={Boolean(busy)} onClick={() => run("status", () => restoreWorkspace(workspace.id), "Workspace restored.")}>
              <ArchiveRestore size={15} aria-hidden="true" />
              {busy === "status" ? "Restoring…" : "Restore workspace"}
            </button>
          ) : (
            <button type="button" className="button button-secondary" disabled={Boolean(busy)} onClick={() => run("status", () => archiveWorkspace(workspace.id), "Workspace archived. It's now read-only.")}>
              <Archive size={15} aria-hidden="true" />
              {busy === "status" ? "Archiving…" : "Archive workspace"}
            </button>
          )}
        </div>
      </div>

      <div className="settings-block">
        <h3 className="settings-title">Transfer ownership</h3>
        <p className="muted">The new owner gets every owner control; you stay in the workspace as a member. Both of you get an email.</p>
        {archived ? (
          <p className="field-hint">Restore the workspace to transfer it.</p>
        ) : members && members.length === 0 ? (
          <p className="field-hint">Invite someone first: ownership can only go to a current member.</p>
        ) : (
          <div className="inline-form">
            <div className="field field-grow">
              <label htmlFor={transferId}>New owner</label>
              <select id={transferId} value={newOwner} onChange={(event) => setNewOwner(event.target.value)} disabled={!members}>
                <option value="">{members ? "Choose a member" : "Loading members…"}</option>
                {(members ?? []).map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {member.fullName} (account {member.userId})
                  </option>
                ))}
              </select>
            </div>
            <button type="button" className="button button-secondary" disabled={Boolean(busy)} onClick={transfer}>
              <ArrowRightLeft size={15} aria-hidden="true" />
              {busy === "transfer" ? "Transferring…" : "Transfer"}
            </button>
          </div>
        )}
        {message?.tone === "error" && note("transfer")}
      </div>

      <div className="settings-block settings-danger">
        <h3 className="settings-title">Delete workspace</h3>
        <p className="muted">
          Deletes the workspace and every scan saved to it. This can't be undone. Remove the other members (or transfer ownership)
          first.
        </p>
        <div className="inline-form">
          <div className="field field-grow">
            <label htmlFor={deleteId}>
              Type <strong>{workspace.name}</strong> to confirm
            </label>
            <input id={deleteId} type="text" autoComplete="off" value={confirmName} onChange={(event) => setConfirmName(event.target.value)} />
          </div>
          <button type="button" className="button button-danger" disabled={Boolean(busy)} onClick={remove}>
            <Trash2 size={15} aria-hidden="true" />
            {busy === "delete" ? "Deleting…" : "Delete workspace"}
          </button>
        </div>
        {message?.tone === "error" && note("delete")}
      </div>
    </div>
  );
}

// Owners invite an existing account; the invitee pastes the code to join.
// The API has no invitation list, so codes issued here are kept for this visit.
function InvitationPanel({ ownedWorkspaces, accountId }) {
  const workspaceFieldId = useId();
  const inviteeFieldId = useId();
  const [workspaceId, setWorkspaceId] = useState("");
  const [invitee, setInvitee] = useState("");
  const [issued, setIssued] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (ownedWorkspaces.length === 0) return null;
  const selected = ownedWorkspaces.find((w) => w.id === Number(workspaceId)) ?? ownedWorkspaces[0];

  // SRS FR-2.2: invite by email; an account ID still works.
  async function handleInvite(event) {
    event.preventDefault();
    const value = invitee.trim();
    const isId = /^\d+$/.test(value);
    if (!value) return setError("Enter the email address of the person you're inviting.");
    if (isId ? Number(value) === accountId : false) return setError("You're already the owner of this workspace.");
    if (!isId && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return setError("Enter a full email address, such as name@example.com.");

    setBusy(true);
    setError("");
    try {
      const { invitation, token, emailed } = await createInvitation(selected.id, isId ? { inviteeId: Number(value) } : { email: value });
      setIssued((current) => [
        { ...invitation, token, emailed, sentTo: isId ? `Account ${value}` : value, workspaceName: selected.name, status: "pending" },
        ...current,
      ]);
      setInvitee("");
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
          <p>
            We email them a link that works once and expires after 24 hours. They join after accepting it. The code is also shown
            here in case the email doesn't arrive.
          </p>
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
          <label htmlFor={inviteeFieldId}>Their email</label>
          <input
            id={inviteeFieldId}
            type="text"
            inputMode="email"
            autoComplete="off"
            placeholder="name@example.com or an account ID"
            maxLength={255}
            value={invitee}
            onChange={(event) => setInvitee(event.target.value)}
          />
        </div>
        <button type="submit" className="button button-primary" disabled={busy}>
          {busy ? "Sending…" : "Send invitation"}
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
                  {invite.sentTo} to {invite.workspaceName}
                </strong>
                {invite.status === "pending" && (
                  <span className="ml-2 text-sm text-muted">{invite.emailed ? "Email sent" : "Email couldn't be sent: share the code below"}</span>
                )}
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
  // Opened from the invitation email: the code is already filled in.
  const [code, setCode] = useState(() => readInviteCode(window.location.hash));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!code.trim()) {
      setMessage({ tone: "error", text: "Paste the invitation code first." });
      return;
    }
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
          <button type="submit" className="button button-primary" disabled={busy}>
            {busy ? "Joining…" : "Join workspace"}
          </button>
        </div>
      </form>
    </section>
  );
}

function AccountIdCard({ accountId }) {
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
        <CopyButton text={accountId} />
      </div>
    </section>
  );
}

export default Workspace;

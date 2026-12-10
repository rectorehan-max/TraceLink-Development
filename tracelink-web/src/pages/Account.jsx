import { useId, useState } from "react";

import { Check, X } from "lucide-react";

import PageHeader from "../components/PageHeader";
import { checkPassword, nameError } from "../lib/signupRules";
import { archiveAccount, changePassword, deleteAccount, updateProfile } from "../services/api";

function Account({ account, onAccountChange, onPasswordChanged, onOpenSupport, onAccountClosed }) {
  return (
    <div className="page page-narrow">
      <PageHeader title="Account settings">Your name, sign-in details and account ID.</PageHeader>
      <ProfileForm account={account} onAccountChange={onAccountChange} />
      <PasswordForm account={account} onPasswordChanged={onPasswordChanged} />
      <YourData account={account} onOpenSupport={onOpenSupport} />
      <CloseAccount onAccountClosed={onAccountClosed} />
    </div>
  );
}

// Data Privacy Act of 2012 rights. Archive and delete are self-service below
// (SRS FR-1.6, FR-1.7); a copy of your data still goes through Support.
function YourData({ account, onOpenSupport }) {
  const canRaiseTicket = account.internalRole === "USER";
  return (
    <section className="panel" aria-labelledby="data-heading">
      <div className="panel-head">
        <div>
          <h2 id="data-heading">Your data and privacy</h2>
          <p>Under the Data Privacy Act of 2012 you can ask for a copy of your data, and archive or delete your account.</p>
        </div>
      </div>
      <div className="panel-body form-stack">
        <p className="muted">
          A copy of your data isn't self-service yet.{" "}
          {canRaiseTicket ? "Send a request through Support and the team will handle it." : "Ask a system administrator."}{" "}
          Read how TraceLink uses your data in the <a href="#/privacy">Privacy Policy</a> and the{" "}
          <a href="#/terms">Terms of Use</a>.
        </p>
        {canRaiseTicket && onOpenSupport && (
          <div>
            <button type="button" className="button button-secondary" onClick={onOpenSupport}>
              Send a data request
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

// SRS FR-1.6 / FR-1.7 / S8: both need the current password. Delete also needs
// the word DELETE, and is refused while you own a workspace with other members.
function CloseAccount({ onAccountClosed }) {
  const passwordId = useId();
  const confirmId = useId();
  const [action, setAction] = useState(null); // "archive" | "delete"
  const [password, setPassword] = useState("");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [blocking, setBlocking] = useState([]);

  function choose(next) {
    setAction(next);
    setPassword("");
    setTyped("");
    setError("");
    setBlocking([]);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!password) return setError("Enter your current password to confirm.");
    if (action === "delete" && typed !== "DELETE") return setError("Type DELETE in capitals to confirm.");
    setBusy(true);
    setError("");
    try {
      if (action === "archive") {
        await archiveAccount(password);
        onAccountClosed("Your account is archived and you're signed out. A system administrator can restore it.");
      } else {
        await deleteAccount(password);
        onAccountClosed("Your account is closed and you're signed out. Your past work stays as de-identified records.");
      }
    } catch (err) {
      setBusy(false);
      setBlocking(err.data?.workspaces ?? []);
      // D-04 closure blockers, explained in plain words.
      const hints = {
        TRANSFER_OWNERSHIP_REQUIRED: "Transfer or empty these workspaces first: you own them and other people still belong to them.",
        ACTIVE_SCAN: "A scan you started is still running. Wait for it to finish, then try again.",
        ACTIVE_SUPPORT_ASSIGNMENT: "You still have open support tickets assigned to you. Reassign or resolve them first.",
        LAST_ACTIVE_ADMIN: "You're the only active system administrator. Give another account that role first.",
      };
      setError(hints[err.code] ?? err.message);
    }
  }

  return (
    <section className="panel panel-danger" aria-labelledby="close-heading">
      <div className="panel-head">
        <div>
          <h2 id="close-heading">Archive or delete your account</h2>
          <p>Both sign you out on every device.</p>
        </div>
      </div>
      <div className="panel-body form-stack">
        <ul className="close-options">
          <li>
            <strong>Archive</strong> deactivates the account but keeps your profile, scans and workspace memberships. A
            system administrator can restore it; you then sign in with your existing password.
          </li>
          <li>
            <strong>Delete</strong> closes the account for good: your name and email are removed and your password stops
            working. Your scans and review history are kept as records, no longer linked to your name, and workspaces you
            own alone are archived. It can't be undone or restored.
          </li>
          <li>
            Either one is blocked while you own a workspace with other members (transfer it first), have a scan running, or
            have an open support assignment.
          </li>
        </ul>
        <div className="button-row">
          <button type="button" className={`button ${action === "archive" ? "button-primary" : "button-secondary"}`} onClick={() => choose("archive")} aria-pressed={action === "archive"}>
            Archive account
          </button>
          <button type="button" className={`button ${action === "delete" ? "button-danger" : "button-ghost button-danger-text"}`} onClick={() => choose("delete")} aria-pressed={action === "delete"}>
            Delete account
          </button>
        </div>

        {action && (
          <form className="form-stack close-confirm" onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor={passwordId}>Current password</label>
              <input id={passwordId} type="password" autoComplete="current-password" maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} />
            </div>
            {action === "delete" && (
              <div className="field">
                <label htmlFor={confirmId}>Type DELETE to confirm</label>
                <input id={confirmId} type="text" autoComplete="off" value={typed} onChange={(event) => setTyped(event.target.value)} />
              </div>
            )}
            {error && (
              <div className="field-error" role="alert">
                <p>{error}</p>
                {blocking.length > 0 && (
                  <ul>
                    {blocking.map((workspace) => (
                      <li key={workspace.id}>
                        {workspace.name}: open <a href="#/workspaces">Workspaces</a> and transfer ownership
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <div className="button-row">
              <button type="submit" className={`button ${action === "delete" ? "button-danger" : "button-primary"}`} disabled={busy}>
                {busy ? "Working…" : action === "delete" ? "Delete my account" : "Archive my account"}
              </button>
              <button type="button" className="button button-ghost" onClick={() => choose(null)} disabled={busy}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

function ProfileForm({ account, onAccountChange }) {
  const nameId = useId();
  const [fullName, setFullName] = useState(account.fullName);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    if (fullName.trim() === account.fullName) {
      setMessage({ tone: "error", text: "That's already your name. Type a new one to save it." });
      return;
    }
    const problem = nameError(fullName);
    if (problem) {
      setMessage({ tone: "error", text: problem });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const updated = await updateProfile(fullName.trim());
      onAccountChange(updated);
      setMessage({ tone: "ok", text: "Name saved." });
    } catch (err) {
      setMessage({ tone: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="profile-heading">
      <div className="panel-head">
        <div>
          <h2 id="profile-heading">Profile</h2>
        </div>
      </div>
      <form className="panel-body form-stack" onSubmit={handleSubmit} noValidate>
        <dl className="facts facts-inline">
          <div>
            <dt>Email</dt>
            <dd>{account.email}</dd>
          </div>
          <div>
            <dt>Account ID</dt>
            <dd className="code">{account.id}</dd>
          </div>
        </dl>
        <div className="field">
          <label htmlFor={nameId}>Display name</label>
          <input id={nameId} type="text" maxLength={150} autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} />
        </div>
        {message && (
          <p className={message.tone === "ok" ? "banner banner-ok" : "field-error"} role={message.tone === "ok" ? "status" : "alert"}>
            {message.text}
          </p>
        )}
        <div>
          <button type="submit" className="button button-primary" disabled={busy}>
            {busy ? "Saving…" : "Save name"}
          </button>
        </div>
      </form>
    </section>
  );
}

function PasswordForm({ account, onPasswordChanged }) {
  const currentId = useId();
  const nextId = useId();
  const confirmId = useId();
  const hintId = useId();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const strength = checkPassword(next, { email: account.email, fullName: account.fullName });

  async function handleSubmit(event) {
    event.preventDefault();
    if (!current) return setError("Enter your current password.");
    if (!strength.strong) return setError("Choose a new password that meets every rule.");
    if (next !== confirm) return setError("The new passwords don't match.");
    if (next === current) return setError("Choose a password different from your current one.");

    setBusy(true);
    setError("");
    try {
      await changePassword(current, next);
      onPasswordChanged();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="password-heading">
      <div className="panel-head">
        <div>
          <h2 id="password-heading">Password</h2>
          <p>Changing it signs you out everywhere, including here.</p>
        </div>
      </div>
      <form className="panel-body form-stack" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor={currentId}>Current password</label>
          <input id={currentId} type="password" maxLength={128} autoComplete="current-password" value={current} onChange={(event) => setCurrent(event.target.value)} />
        </div>
        <div className="field">
          <label htmlFor={nextId}>New password</label>
          <input
            id={nextId}
            type="password"
            maxLength={128}
            autoComplete="new-password"
            aria-describedby={hintId}
            value={next}
            onChange={(event) => setNext(event.target.value)}
          />
          <ul id={hintId} className="password-rules">
            {strength.rules.map((rule) => (
              <li key={rule.id} className={rule.met ? "is-met" : undefined}>
                {rule.met ? <Check size={14} aria-hidden="true" /> : <X size={14} aria-hidden="true" />}
                <span>
                  {rule.label}
                  <span className="sr-only">{rule.met ? " (met)" : " (not met)"}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="field">
          <label htmlFor={confirmId}>Confirm new password</label>
          <input id={confirmId} type="password" maxLength={128} autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} />
        </div>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <div>
          <button type="submit" className="button button-primary" disabled={busy}>
            {busy ? "Changing…" : "Change password"}
          </button>
        </div>
      </form>
    </section>
  );
}

export default Account;

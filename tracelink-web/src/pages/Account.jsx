import { useId, useState } from "react";

import PageHeader from "../components/PageHeader";
import { changePassword, updateProfile } from "../services/api";

const MIN_PASSWORD = 12;

function Account({ account, onAccountChange, onPasswordChanged }) {
  return (
    <div className="page page-narrow">
      <PageHeader title="Account settings">Your name, sign-in details and account ID.</PageHeader>
      <ProfileForm account={account} onAccountChange={onAccountChange} />
      <PasswordForm onPasswordChanged={onPasswordChanged} />
    </div>
  );
}

function ProfileForm({ account, onAccountChange }) {
  const nameId = useId();
  const [fullName, setFullName] = useState(account.fullName);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!fullName.trim()) {
      setMessage({ tone: "error", text: "Enter your name." });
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
          <button type="submit" className="button button-primary" disabled={busy || fullName.trim() === account.fullName}>
            {busy ? "Saving…" : "Save name"}
          </button>
        </div>
      </form>
    </section>
  );
}

function PasswordForm({ onPasswordChanged }) {
  const currentId = useId();
  const nextId = useId();
  const confirmId = useId();
  const hintId = useId();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    if (next.length < MIN_PASSWORD) return setError(`Use a new password with at least ${MIN_PASSWORD} characters.`);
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
          <p id={hintId} className="field-hint">
            At least {MIN_PASSWORD} characters.
          </p>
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
          <button type="submit" className="button button-primary" disabled={busy || !current || !next}>
            {busy ? "Changing…" : "Change password"}
          </button>
        </div>
      </form>
    </section>
  );
}

export default Account;

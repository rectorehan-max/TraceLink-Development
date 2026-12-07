import { useId, useState } from "react";

import { ArrowLeft, Check, X } from "lucide-react";

import BrandMark from "../components/BrandMark";
import { PASSWORD_MAX, checkPassword } from "../lib/signupRules";
import { confirmPasswordReset } from "../services/api";

// SRS FR-1.4: opened from the emailed link (#/reset-password?token=...). The
// link works once, for 30 minutes; a used or expired link changes nothing.

function ResetPassword({ token, onDone }) {
  const passwordId = useId();
  const confirmId = useId();
  const rulesId = useId();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const strength = checkPassword(password, {});

  async function handleSubmit(event) {
    event.preventDefault();
    if (!token) return setError("This link is incomplete. Ask for a new reset link from the sign-in page.");
    if (!strength.strong) return setError("Choose a password that meets every rule below.");
    if (password !== confirm) return setError("The passwords don't match.");
    setBusy(true);
    setError("");
    try {
      await confirmPasswordReset(token, password);
      onDone("Password changed. Sign in with your new password.");
    } catch (err) {
      setBusy(false);
      setError(err.message);
    }
  }

  return (
    <div className="auth">
      <div className="auth-panel">
        <div className="brand auth-brand">
          <span className="brand-mark" aria-hidden="true">
            <BrandMark />
          </span>
          <span className="brand-copy">
            <strong>TraceLink</strong>
            <small>SEO URL validation</small>
          </span>
        </div>
        <h1>Choose a new password</h1>
        <p className="auth-lede">This signs you out on every device. The link works once, within 30 minutes of the email.</p>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor={passwordId}>New password</label>
            <input id={passwordId} type="password" autoComplete="new-password" maxLength={PASSWORD_MAX} aria-describedby={rulesId} value={password} onChange={(event) => setPassword(event.target.value)} />
            <ul id={rulesId} className="password-rules">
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
            <input id={confirmId} type="password" autoComplete="new-password" maxLength={PASSWORD_MAX} value={confirm} onChange={(event) => setConfirm(event.target.value)} />
          </div>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="button button-primary button-block" disabled={busy}>
            {busy ? "Saving…" : "Save new password"}
          </button>
        </form>
        <p className="auth-switch">
          <button type="button" className="link-button" onClick={() => onDone("")}>
            <ArrowLeft size={14} aria-hidden="true" /> Back to sign in
          </button>
        </p>
      </div>
    </div>
  );
}

export default ResetPassword;

import { useId, useRef, useState } from "react";

import { Link2 } from "lucide-react";

import { DEMO_ACTORS, DEMO_PASSWORD } from "../lib/demoActors";

import { register, signIn } from "../services/api";

const MIN_PASSWORD = 12;

function SignIn({ notice, onSignedIn }) {
  const [mode, setMode] = useState("sign-in");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [demoKey, setDemoKey] = useState(null);
  const submitRef = useRef(null);

  // Demo sign-in: fills the form for one actor; the person still presses Sign in.
  function chooseDemo(actor) {
    setMode("sign-in");
    setError("");
    setEmail(actor.email);
    setPassword(DEMO_PASSWORD);
    setDemoKey(actor.key);
    requestAnimationFrame(() => submitRef.current?.focus());
  }
  const demoActor = DEMO_ACTORS.find((actor) => actor.key === demoKey);

  const nameId = useId();
  const emailId = useId();
  const passwordId = useId();
  const hintId = useId();

  const isRegister = mode === "register";

  function switchMode(next) {
    setMode(next);
    setError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (isRegister && !fullName.trim()) {
      setError("Enter your name.");
      return;
    }
    if (isRegister && password.length < MIN_PASSWORD) {
      setError(`Use a password with at least ${MIN_PASSWORD} characters.`);
      return;
    }

    setBusy(true);
    setError("");
    try {
      const account = isRegister
        ? await register({ fullName: fullName.trim(), email, password })
        : await signIn(email, password);
      onSignedIn(account);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <div className="auth-panel">
        <div className="brand auth-brand">
          <span className="brand-mark" aria-hidden="true">
            <Link2 size={18} strokeWidth={2.4} />
          </span>
          <span className="brand-copy">
            <strong>TraceLink</strong>
            <small>SEO URL validation</small>
          </span>
        </div>

        <h1>{isRegister ? "Create your account" : "Sign in to TraceLink"}</h1>
        <p className="auth-lede">
          {isRegister
            ? "Check spreadsheets of links, review what's broken, and share scans with your team."
            : "Upload URL batches, follow scan progress, and export the results."}
        </p>

        {notice && !error && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          {isRegister && (
            <div className="field">
              <label htmlFor={nameId}>Full name</label>
              <input
                id={nameId}
                type="text"
                autoComplete="name"
                value={fullName}
                maxLength={150}
                onChange={(event) => setFullName(event.target.value)}
              />
            </div>
          )}

          <div className="field">
            <label htmlFor={emailId}>Email</label>
            <input
              id={emailId}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor={passwordId}>Password</label>
            <input
              id={passwordId}
              type="password"
              maxLength={128}
              autoComplete={isRegister ? "new-password" : "current-password"}
              value={password}
              aria-describedby={isRegister ? hintId : undefined}
              onChange={(event) => setPassword(event.target.value)}
            />
            {isRegister && (
              <p id={hintId} className="field-hint">
                At least {MIN_PASSWORD} characters.
              </p>
            )}
          </div>

          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}

          <button ref={submitRef} type="submit" className="button button-primary button-block" disabled={busy}>
            {busy
              ? isRegister
                ? "Creating account…"
                : "Signing in…"
              : isRegister
                ? "Create account"
                : demoActor
                  ? `Sign in as ${demoActor.actor}`
                  : "Sign in"}
          </button>
        </form>

        {DEMO_PASSWORD && !isRegister && (
          <section className="demo-signin" aria-labelledby="demo-heading">
            <h2 id="demo-heading">Demo sign-in</h2>
            <p className="field-hint">
              Local test accounts, one for each actor in the TraceLink paper. Choose one to fill in the form.
            </p>
            <ul className="demo-actors">
              {DEMO_ACTORS.map((actor) => (
                <li key={actor.key}>
                  <button
                    type="button"
                    className={`demo-actor${demoKey === actor.key ? " is-selected" : ""}`}
                    aria-pressed={demoKey === actor.key}
                    onClick={() => chooseDemo(actor)}
                  >
                    <span className="demo-actor-head">
                      <strong>{actor.actor}</strong>
                      <span className={`pill ${actor.kind === "Internal" ? "tone-pending" : "role-member"}`}>{actor.kind}</span>
                    </span>
                    <small>{actor.scope}</small>
                  </button>
                </li>
              ))}
            </ul>
            {demoActor?.note && <p className="demo-note">{demoActor.note}</p>}
          </section>
        )}

        <p className="auth-switch">
          {isRegister ? "Already have an account?" : "New to TraceLink?"}{" "}
          <button type="button" className="link-button" onClick={() => switchMode(isRegister ? "sign-in" : "register")}>
            {isRegister ? "Sign in" : "Create an account"}
          </button>
        </p>
      </div>
    </div>
  );
}

export default SignIn;

import { useEffect, useId, useRef, useState } from "react";

import { Check, Eye, EyeOff, ScrollText, ShieldCheck, X } from "lucide-react";

import BrandMark from "../components/BrandMark";

import { DEMO_ACTORS, DEMO_PASSWORD } from "../lib/demoActors";
import { PASSWORD_MAX, checkPassword, emailError, nameError } from "../lib/signupRules";
import { register, requestPasswordReset, signIn } from "../services/api";

// After this many failed sign-ins in a row, the form pauses briefly. The API
// should also limit attempts; this only slows down guessing from this page.
const MAX_FAILURES = 5;
const COOLDOWN_SECONDS = 30;

function SignIn({ notice, onSignedIn }) {
  const [mode, setMode] = useState("sign-in");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [demoKey, setDemoKey] = useState(null);
  const [failures, setFailures] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const submitRef = useRef(null);

  const nameId = useId();
  const emailId = useId();
  const passwordId = useId();
  const confirmId = useId();
  const rulesId = useId();
  const agreeId = useId();

  const isRegister = mode === "register";
  const secondsLeft = Math.max(0, Math.ceil((lockedUntil - now) / 1000));
  const locked = secondsLeft > 0;

  useEffect(() => {
    if (!lockedUntil) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [lockedUntil]);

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

  function switchMode(next) {
    setMode(next);
    setError("");
    setTouched({});
    setSubmitted(false);
    setConfirm("");
    setAgreed(false);
  }

  const strength = checkPassword(password, { email, fullName });
  const errors = isRegister
    ? {
        name: nameError(fullName),
        email: emailError(email),
        password: strength.strong ? "" : "Choose a password that meets every rule below.",
        confirm: !confirm ? "Type your password again." : confirm !== password ? "The passwords don't match." : "",
        agree: agreed ? "" : "Agree to the Terms of Use and Privacy Policy to create an account.",
      }
    : {
        email: email.trim() ? "" : "Enter your email address.",
        password: password ? "" : "Enter your password.",
      };
  const show = (field) => (submitted || touched[field]) && errors[field];
  const touch = (field) => () => setTouched((current) => ({ ...current, [field]: true }));

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitted(true);
    if (locked) return;
    if (Object.values(errors).some(Boolean)) {
      setError("");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const account = isRegister
        ? await register({ fullName: fullName.trim(), email: email.trim(), password })
        : await signIn(email.trim(), password);
      setFailures(0);
      onSignedIn(account);
    } catch (err) {
      setBusy(false);
      if (!isRegister && err.status === 401) {
        const next = failures + 1;
        setFailures(next);
        if (next >= MAX_FAILURES) {
          setLockedUntil(Date.now() + COOLDOWN_SECONDS * 1000);
          setNow(Date.now());
          setFailures(0);
          setError(`Too many attempts. Wait ${COOLDOWN_SECONDS} seconds, then try again.`);
          return;
        }
      }
      setError(err.message);
    }
  }

  if (mode === "forgot") {
    return <ForgotPassword initialEmail={email} onBack={() => setMode("sign-in")} />;
  }

  function fieldError(field) {
    const message = show(field);
    return message ? (
      <p className="field-error" id={`${field}-error`} role="alert">
        {message}
      </p>
    ) : null;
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
                aria-invalid={Boolean(show("name"))}
                aria-describedby={show("name") ? "name-error" : undefined}
                onBlur={touch("name")}
                onChange={(event) => setFullName(event.target.value)}
              />
              {fieldError("name")}
            </div>
          )}

          <div className="field">
            <label htmlFor={emailId}>Email</label>
            <input
              id={emailId}
              type="email"
              autoComplete="email"
              value={email}
              maxLength={255}
              aria-invalid={Boolean(show("email"))}
              aria-describedby={show("email") ? "email-error" : undefined}
              onBlur={touch("email")}
              onChange={(event) => setEmail(event.target.value)}
            />
            {fieldError("email")}
          </div>

          <div className="field">
            <label htmlFor={passwordId}>Password</label>
            <div className="password-input">
              <input
                id={passwordId}
                type={showPassword ? "text" : "password"}
                maxLength={PASSWORD_MAX}
                autoComplete={isRegister ? "new-password" : "current-password"}
                value={password}
                aria-invalid={Boolean(show("password"))}
                aria-describedby={isRegister ? rulesId : show("password") ? "password-error" : undefined}
                onBlur={touch("password")}
                onChange={(event) => setPassword(event.target.value)}
              />
              <button
                type="button"
                className="icon-button password-toggle"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {isRegister ? (
              <div id={rulesId} className="password-strength">
                <div className="strength-meter" aria-hidden="true">
                  {[1, 2, 3, 4].map((step) => (
                    <span key={step} className={step <= strength.score ? `is-on score-${strength.score}` : undefined} />
                  ))}
                </div>
                {password && <p className="strength-label">Strength: {strength.label}</p>}
                <ul className="password-rules">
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
                {fieldError("password")}
              </div>
            ) : (
              <>
                {fieldError("password")}
                <button type="button" className="link-button forgot-link" onClick={() => setMode("forgot")}>
                  Forgot your password?
                </button>
              </>
            )}
          </div>

          {isRegister && (
            <div className="field">
              <label htmlFor={confirmId}>Confirm password</label>
              <input
                id={confirmId}
                type={showPassword ? "text" : "password"}
                maxLength={PASSWORD_MAX}
                autoComplete="new-password"
                value={confirm}
                aria-invalid={Boolean(show("confirm"))}
                aria-describedby={show("confirm") ? "confirm-error" : undefined}
                onBlur={touch("confirm")}
                onChange={(event) => setConfirm(event.target.value)}
              />
              {fieldError("confirm")}
            </div>
          )}

          {isRegister && (
            <div className="consent">
              <input id={agreeId} type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
              <label htmlFor={agreeId}>
                I agree to the <a href="#/terms" target="_blank" rel="noreferrer">Terms of Use</a> and the{" "}
                <a href="#/privacy" target="_blank" rel="noreferrer">Privacy Policy</a>, including how TraceLink
                processes my personal data under the Data Privacy Act of 2012.
              </label>
              {fieldError("agree")}
            </div>
          )}

          {error && (
            <p className="field-error" role="alert">
              {locked ? `Too many attempts. Try again in ${secondsLeft} seconds.` : error}
            </p>
          )}

          <button ref={submitRef} type="submit" className="button button-primary button-block" disabled={busy || locked}>
            {locked
              ? `Try again in ${secondsLeft}s`
              : busy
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
        <nav className="auth-legal" aria-label="Legal">
          <a href="#/terms" className="legal-button">
            <ScrollText size={14} aria-hidden="true" />
            Terms of Use
          </a>
          <a href="#/privacy" className="legal-button">
            <ShieldCheck size={14} aria-hidden="true" />
            Privacy Policy
          </a>
        </nav>
      </div>
    </div>
  );
}

// SRS FR-1.4: asks for an emailed reset link. The reply is the same whether or
// not the address has an account, so this can't be used to look people up.
function ForgotPassword({ initialEmail, onBack }) {
  const emailId = useId();
  const [email, setEmail] = useState(initialEmail);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    const problem = emailError(email);
    if (problem) return setError(problem);
    setBusy(true);
    setError("");
    try {
      const { message } = await requestPasswordReset(email.trim());
      setSent(message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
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
        <h1>Reset your password</h1>
        <p className="auth-lede">Enter your account's email. We'll send a link that lets you choose a new password within 30 minutes.</p>
        {sent ? (
          <p className="notice" role="status">
            {sent} Check your inbox, including spam.
          </p>
        ) : (
          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor={emailId}>Email</label>
              <input id={emailId} type="email" autoComplete="email" maxLength={255} value={email} onChange={(event) => setEmail(event.target.value)} />
            </div>
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="button button-primary button-block" disabled={busy}>
              {busy ? "Sending…" : "Send reset link"}
            </button>
          </form>
        )}
        <p className="auth-switch">
          <button type="button" className="link-button" onClick={onBack}>
            Back to sign in
          </button>
        </p>
      </div>
    </div>
  );
}

export default SignIn;

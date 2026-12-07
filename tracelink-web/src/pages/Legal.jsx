import { ArrowLeft, ArrowUp, FileWarning, ScrollText, ShieldCheck } from "lucide-react";

import BrandMark from "../components/BrandMark";

// Terms of Use and Privacy Policy. Both are drafts for the team: they describe
// what TraceLink actually stores (tracelink-api/prisma/schema.prisma) and the
// data subject rights in the Data Privacy Act of 2012 (Republic Act 10173), but
// nobody with legal training has reviewed them. Bracketed items are for the
// team to fill in before deployment.

const DRAFT_DATE = "4 December 2026";

const DOCS = {
  terms: {
    title: "Terms of Use",
    sections: [
      {
        heading: "1. About these terms",
        body: [
          "TraceLink is a student capstone project that checks lists of URLs for SEO work: whether each link still works, what its page contains, and, where enabled, an AI-assisted evaluation, followed by human review. By creating an account you agree to these terms.",
        ],
      },
      {
        heading: "2. Your account",
        body: [
          "Use your real name and an email address you control. Keep your password private and don't share your account; each account is for one person.",
          "You're responsible for what happens under your account. If you think someone else has used it, change your password and tell support.",
        ],
      },
      {
        heading: "3. Acceptable use",
        list: [
          "Only submit URLs you are allowed to check, such as your own sites or sites you work on for a client.",
          "TraceLink does not bypass CAPTCHAs, paywalls or logins, and you may not use it to try.",
          "Don't use TraceLink to overload, probe or attack any website, including TraceLink itself.",
          "Upload spreadsheets of URLs only. Don't include other people's personal information in them.",
          "Don't try to reach scans, workspaces or tickets that weren't shared with you.",
        ],
      },
      {
        heading: "4. Workspaces",
        body: [
          "Everyone in a workspace can open and export the scans saved to it. Workspace owners decide who joins and which role they have, and should remove members who no longer need access.",
        ],
      },
      {
        heading: "5. Results",
        body: [
          "Link checks and page analysis are automated, and AI evaluations are assistive and clearly labelled. Any of them can be wrong. Manual review keeps the original automated result, and you are responsible for decisions you make from a report.",
        ],
      },
      {
        heading: "6. Internal staff",
        body: [
          "Support staff, system administrators and platform operators can see only what their role needs, such as support tickets, job diagnostics or service health, and use that access only to run and support the service.",
        ],
      },
      {
        heading: "7. Suspension and changes",
        body: [
          "Accounts that break these terms may be suspended. The service is under development and is provided as it is, without a guarantee of availability. We may update these terms and will show the new date here.",
        ],
      },
      {
        heading: "8. Contact",
        body: ["Questions about these terms: [project contact email, to be set by the team]."],
      },
    ],
  },
  privacy: {
    title: "Privacy Policy",
    sections: [
      {
        heading: "1. Who we are",
        body: [
          "TraceLink is operated by its project team as personal information controller under the Data Privacy Act of 2012 (Republic Act 10173). Data Protection Officer: [name and contact, to be assigned by the team].",
        ],
      },
      {
        heading: "2. What we collect",
        list: [
          "Account details: your full name, email address and account status. Your password is never stored, only a one-way scrypt hash of it.",
          "Sign-in sessions: a hashed session token and when it expires (24 hours after sign-in).",
          "Your uploads: the file name, the URLs in it, an optional target keyword, and which rows were invalid or duplicated.",
          "Scan results for each URL: HTTP status, redirects, final address, response time and content type.",
          "Page analysis: each page's title, meta description, headings, link and form counts, a short text excerpt and a content fingerprint.",
          "AI evaluations (when enabled): the keyword and the evaluation's ratings and explanation.",
          "Your activity in shared work: manual reviews with their reasons, review assignments, workspace membership and invitations.",
          "Support tickets: the subject, description and resolution.",
        ],
      },
      {
        heading: "3. Why we use it",
        list: [
          "To create and secure your account and keep you signed in.",
          "To run the scans you ask for and show, share and export their results.",
          "To let workspace members work together and support staff help you.",
          "To keep the service running and investigate problems.",
        ],
        body: ["We process this data with your consent, given when you create an account, and to provide the service you asked for. We don't sell it or use it for advertising."],
      },
      {
        heading: "4. Who can see it",
        list: [
          "You, and members of any workspace you save a scan to.",
          "Support staff, for the tickets you send.",
          "System administrators and platform operators, only as their role needs to run the service.",
          "The AI provider, once live evaluation is enabled: the page excerpt and keyword for each evaluated page. Evaluation is currently a labelled test mock, and no data leaves TraceLink for it.",
        ],
      },
      {
        heading: "5. How long we keep it",
        body: [
          "Sign-in sessions end after 24 hours and workspace invitations after 24 hours. Retention periods for accounts, scans and tickets are [to be set by the team] and will be listed here before deployment.",
        ],
      },
      {
        heading: "6. Your rights",
        body: ["Under the Data Privacy Act of 2012 you have the right to:"],
        list: [
          "be informed about how your personal data is processed;",
          "access your personal data;",
          "object to processing;",
          "have inaccurate data corrected (you can change your name in Account settings);",
          "have your data erased or blocked;",
          "receive a copy of your data in a portable format;",
          "claim damages, and file a complaint with the National Privacy Commission.",
        ],
        after: [
          "Self-service account archiving, deletion and data export aren't available yet. Until they are, send a request through Support and the team will handle it.",
        ],
      },
      {
        heading: "7. How we protect it",
        body: [
          "Passwords and session tokens are stored only as hashes, every request is checked against your role and workspace membership, and changing your password signs out every session.",
        ],
      },
      {
        heading: "8. Changes and contact",
        body: ["We'll update this policy as the service changes and show the new date here. Privacy questions or requests: [Data Protection Officer contact, to be assigned]."],
      },
    ],
  },
};

const DOC_LINKS = [
  { id: "terms", label: "Terms of Use", icon: ScrollText },
  { id: "privacy", label: "Privacy Policy", icon: ShieldCheck },
];

// Section jumps scroll in place: "#" links would clash with the app's page addresses.
function jumpTo(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  document.getElementById(id)?.focus({ preventScroll: true });
}

function goBack(standalone) {
  if (standalone) {
    window.location.hash = "#/";
  } else if (window.history.length > 1) {
    window.history.back();
  } else {
    window.location.hash = "#/";
  }
}

function Legal({ doc, standalone = false }) {
  const content = DOCS[doc] ?? DOCS.terms;
  const current = DOCS[doc] ? doc : "terms";
  const sectionId = (index) => `legal-${current}-${index + 1}`;

  const article = (
    <article className="legal">
      <div className="legal-toolbar">
        <button type="button" className="button button-ghost button-small" onClick={() => goBack(standalone)}>
          <ArrowLeft size={15} aria-hidden="true" />
          {standalone ? "Back to sign in" : "Back"}
        </button>
        <nav className="legal-switch" aria-label="Legal documents">
          {DOC_LINKS.map(({ id, label, icon: Icon }) => (
            <a
              key={id}
              href={`#/${id}`}
              className={`legal-switch-item${current === id ? " is-active" : ""}`}
              aria-current={current === id ? "page" : undefined}
            >
              <Icon size={15} aria-hidden="true" />
              {label}
            </a>
          ))}
        </nav>
      </div>

      <header className="legal-head">
        <h1 id="legal-top" tabIndex={-1}>
          {content.title}
        </h1>
        <p className="muted">Draft of {DRAFT_DATE}</p>
      </header>

      <p className="banner banner-warn legal-draft" role="note">
        <FileWarning size={16} aria-hidden="true" />
        <span>
          Draft for team review. This text hasn't been reviewed by a lawyer or a data protection officer, and must be approved
          before TraceLink is deployed.
        </span>
      </p>

      <nav className="legal-contents" aria-label="On this page">
        <h2>On this page</h2>
        <ol>
          {content.sections.map((section, index) => (
            <li key={section.heading}>
              <button type="button" className="link-button" onClick={() => jumpTo(sectionId(index))}>
                {section.heading.replace(/^\d+\.\s*/, "")}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      {content.sections.map((section, index) => (
        <section key={section.heading} id={sectionId(index)} tabIndex={-1} className="legal-section">
          <h2>{section.heading}</h2>
          {section.body?.map((text) => (
            <p key={text}>{text}</p>
          ))}
          {section.list && (
            <ul>
              {section.list.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          )}
          {section.after?.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </section>
      ))}

      <div className="legal-end">
        <button type="button" className="button button-secondary button-small" onClick={() => jumpTo("legal-top")}>
          <ArrowUp size={15} aria-hidden="true" />
          Back to top
        </button>
        {DOC_LINKS.filter(({ id }) => id !== current).map(({ id, label, icon: Icon }) => (
          <a key={id} href={`#/${id}`} className="button button-ghost button-small">
            <Icon size={15} aria-hidden="true" />
            Read the {label}
          </a>
        ))}
      </div>
    </article>
  );

  if (!standalone) return <div className="page">{article}</div>;

  return (
    <div className="legal-standalone">
      <a className="brand legal-brand" href="#/">
        <span className="brand-mark" aria-hidden="true">
          <BrandMark />
        </span>
        <span className="brand-copy">
          <strong>TraceLink</strong>
          <small>SEO URL validation</small>
        </span>
      </a>
      {article}
    </div>
  );
}

export default Legal;

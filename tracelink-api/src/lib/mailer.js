// Created date: 20261207
// Outgoing email for password resets and workspace notices (SRS FR-1.4, FR-2.3).
// The SRS leaves the email provider [TO CONFIRM]. Until one is chosen, messages
// are printed to the API console so the flows can be tested locally. Swap the
// body of deliver() for the provider's SDK; callers do not change.
// Links and tokens are never written to the log collections (SRS S5).
const { logEvent } = require("./logger");

const WEB_APP_URL = (process.env.WEB_APP_URL || "http://localhost:5175").replace(/\/+$/, "");

function webLink(hashPath) {
  return `${WEB_APP_URL}/#${hashPath.startsWith("/") ? hashPath : `/${hashPath}`}`;
}

async function deliver({ to, subject, text }) {
  console.log(`\n[mail] To: ${to}\n[mail] Subject: ${subject}\n${text}\n[mail] (no email provider configured; printed instead)\n`);
}

async function sendMail({ to, subject, text, kind }) {
  try {
    await deliver({ to, subject, text });
    logEvent("system_events", {
      event_type: "EMAIL_QUEUED",
      severity: "INFO",
      source_service: "api",
      action: "SEND_EMAIL",
      status: "SUCCESS",
      message: `Email of kind ${kind} prepared`,
      metadata: { kind, provider: "console" },
    });
    return true;
  } catch (error) {
    logEvent("system_events", {
      event_type: "EMAIL_FAILED",
      severity: "ERROR",
      source_service: "api",
      action: "SEND_EMAIL",
      status: "FAILURE",
      message: error.message,
      metadata: { kind },
    });
    return false;
  }
}

module.exports = { sendMail, webLink };

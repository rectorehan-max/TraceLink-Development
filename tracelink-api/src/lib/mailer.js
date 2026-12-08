// Created date: 20261207
// Modified date: 20261208
const { logEvent } = require("./logger");

const production = process.env.NODE_ENV === "production";
const provider = process.env.MAIL_PROVIDER || (production ? "disabled" : "mock");
const sender = process.env.MAIL_FROM?.trim();
const apiKey = process.env.RESEND_API_KEY?.trim();
const webOrigin = new URL(process.env.WEB_APP_URL || "http://localhost:5175");
const resendKinds = new Set(["PASSWORD_RESET", "WORKSPACE_INVITATION", "ACCOUNT_LIFECYCLE",
  "WORKSPACE_OWNERSHIP_RECEIVED", "WORKSPACE_OWNERSHIP_GIVEN"]);

if (!["http:", "https:"].includes(webOrigin.protocol) || webOrigin.username ||
    webOrigin.password || webOrigin.search || webOrigin.hash ||
    (production && provider === "resend" && webOrigin.protocol !== "https:")) {
  throw new Error("Configure WEB_APP_URL with the public frontend URL (HTTPS in production).");
}
if (!["mock", "resend", "disabled"].includes(provider) || (production && provider === "mock")) {
  throw new Error("Invalid MAIL_PROVIDER for this environment.");
}
if (provider === "resend" && (!apiKey || !sender || !process.env.WEB_APP_URL)) {
  throw new Error("Resend requires RESEND_API_KEY, MAIL_FROM and WEB_APP_URL.");
}

function webLink(hashPath) {
  return webOrigin.href.replace(/\/+$/, "") + "/#" + (hashPath.startsWith("/") ? hashPath : "/" + hashPath);
}

async function sendMail({ to, subject, text, kind }) {
  const transport = provider === "resend" && !resendKinds.has(kind) ? "disabled" : provider;
  let reason;
  if (transport === "mock") {
    console.log(`\n[mail mock] To: ${to}\n[mail mock] Subject: ${subject}\n${text}\n`);
  } else if (transport === "resend" && !/^[^\s@<>,;:"\\()\[\]\x00-\x1f\x7f]+@[^\s@<>,;:"\\()\[\]\x00-\x1f\x7f]+\.[^\s@<>,;:"\\()\[\]\x00-\x1f\x7f]+$/.test(to)) {
    reason = "INVALID_RECIPIENT";
  } else if (transport === "resend") {
    const signal = AbortSignal.timeout(5000);
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: sender, to: [to], subject, text }),
        redirect: "error",
        signal,
      });
      if (!response.ok) {
        reason = `HTTP_${response.status}`;
        await response.body?.cancel();
      } else {
        const result = await response.json();
        if (typeof result?.id !== "string" || !result.id) reason = "INVALID_RESPONSE";
      }
    } catch {
      reason ||= signal.aborted ? "TIMEOUT" : "PROVIDER_REQUEST_FAILED";
    }
  } else {
    reason = "DISABLED";
  }

  logEvent("system_events", {
    event_type: reason ? "EMAIL_FAILED" : transport === "mock" ? "EMAIL_MOCKED" : "EMAIL_QUEUED",
    severity: reason ? "WARNING" : "INFO",
    source_service: "api",
    action: "SEND_EMAIL",
    status: reason ? "FAILURE" : "SUCCESS",
    message: reason ? "Email request failed" : transport === "mock" ? "Email printed by local mock" : "Email accepted by Resend",
    metadata: { kind, provider: transport, ...(reason && { reason }) },
  });
  return !reason;
}

module.exports = { sendMail, webLink };

// Display metadata for every row status the API can return.
// `tone` groups statuses by what the person should do next:
//   ok      - the link works
//   error   - the link is broken; fix or replace it
//   warn    - something got in the way; check or retry
//   neutral - the row was never checked (invalid or a repeat)
//   pending - still waiting in the queue
export const STATUS_META = {
  OPERATIONAL: { label: "Working", tone: "ok" },
  BROKEN: { label: "Broken", tone: "error" },
  CLIENT_ERROR: { label: "Client error", tone: "error" },
  SERVER_ERROR: { label: "Server error", tone: "error" },
  RESTRICTED: { label: "Restricted", tone: "warn" },
  TIMEOUT: { label: "Timed out", tone: "warn" },
  NETWORK_ERROR: { label: "Network error", tone: "warn" },
  // The API's fallback when a result has no technical status; also a valid override.
  UNKNOWN: { label: "Unknown result", tone: "warn" },
  TOO_MANY_REDIRECTS: { label: "Redirect loop", tone: "warn" },
  // HTTP 429 after three attempts (SRS FR-4.4, added 20261207).
  RATE_LIMITED: { label: "Rate-limited", tone: "warn" },
  INVALID: { label: "Invalid URL", tone: "neutral" },
  DUPLICATE: { label: "Duplicate", tone: "neutral" },
  PENDING: { label: "Waiting", tone: "pending" },
  // D-05: a selective re-check job only scans the URLs it selected; the other
  // rows of the file appear with this status.
  NOT_SELECTED: { label: "Not re-checked", tone: "neutral" },
};

export const STATUS_ORDER = Object.keys(STATUS_META);

// Groups an SEO Specialist acts on. The API's status filter accepts a comma
// list, so each group filters (and exports) as one value.
export const STATUS_GROUPS = {
  working: {
    label: "Working",
    statuses: ["OPERATIONAL"],
    hint: "These URLs loaded normally.",
  },
  attention: {
    label: "Need attention",
    statuses: STATUS_ORDER.filter((status) => ["error", "warn"].includes(STATUS_META[status].tone)),
    hint: "These URLs were checked but didn't load normally: broken, errors, restricted, timed out, network errors, redirect loops or an unknown result. The Note column says what happened; open Details to review each one.",
  },
  unchecked: {
    label: "Not checked",
    statuses: ["INVALID", "DUPLICATE"],
    hint: "These rows were never requested: either the value isn't a valid URL, or it repeats an earlier row (the Note column names the original row). Fix them in your spreadsheet and upload it again if needed.",
  },
};

export const groupFilter = (key) => STATUS_GROUPS[key].statuses.join(",");
export const groupForFilter = (filter) =>
  Object.keys(STATUS_GROUPS).find((key) => groupFilter(key) === filter) ?? null;

export function statusMeta(status) {
  return STATUS_META[status] || { label: status || "Unknown", tone: "neutral" };
}

export const JOB_STATUS = {
  QUEUED: { label: "Queued", tone: "pending" },
  PROCESSING: { label: "Checking URLs", tone: "pending" },
  COMPLETED: { label: "Finished", tone: "ok" },
  FAILED: { label: "Failed", tone: "error" },
};

// Support ticket fields (SRS FR-8.2, added 20261207; mirrors routes/support.js).
export const TICKET_ISSUE_TYPES = {
  SCAN_PROBLEM: "Scan problem",
  RESULTS_REPORTS: "Results or reports",
  ACCOUNT_ACCESS: "Account or sign-in",
  WORKSPACE: "Workspace",
  DATA_PRIVACY: "Data or privacy request",
  OTHER: "Something else",
};
// ADR 084: categories accepted for an Operator's direct escalation.
export const TECHNICAL_INCIDENT_TYPES = {
  TECHNICAL_INCIDENT: "Technical incident (platform or worker)",
  SCAN_PROBLEM: "Scan problem",
  RESULTS_REPORTS: "Results or reports",
};
export function ticketIssueLabel(type) {
  return TICKET_ISSUE_TYPES[type] ?? (type === "TECHNICAL_INCIDENT" ? "Technical incident" : "Something else");
}
export const TICKET_SEVERITIES = {
  LOW: { label: "Low", tone: "neutral" },
  MEDIUM: { label: "Medium", tone: "pending" },
  HIGH: { label: "High", tone: "warn" },
  CRITICAL: { label: "Critical", tone: "error" },
};

// Statuses a reviewer may set when overriding a result (mirrors the API).
export const OVERRIDE_STATUSES = [
  "OPERATIONAL",
  "RESTRICTED",
  "BROKEN",
  "CLIENT_ERROR",
  "SERVER_ERROR",
  "TOO_MANY_REDIRECTS",
  "RATE_LIMITED",
  "TIMEOUT",
  "NETWORK_ERROR",
  "UNKNOWN",
];

export const FINDING_OPTIONS = [
  { value: "MISSING_TITLE", label: "Missing title" },
  { value: "MISSING_META_DESCRIPTION", label: "Missing meta description" },
  { value: "MISSING_H1", label: "Missing H1" },
  { value: "MULTIPLE_H1", label: "More than one H1" },
  { value: "INSUFFICIENT_CONTENT", label: "Too little content" },
  { value: "ANALYSIS_FAILED", label: "Analysis failed" },
];

export const FINDING_LABELS = Object.fromEntries(FINDING_OPTIONS.map((o) => [o.value, o.label]));

// AI evaluation enum values -> words, with the tone each one deserves.
export const EVALUATION_VALUES = {
  RELEVANT: ["Relevant", "ok"],
  PARTIAL: ["Partly", "warn"],
  IRRELEVANT: ["Not relevant", "error"],
  GOOD: ["Good", "ok"],
  FAIR: ["Fair", "warn"],
  POOR: ["Poor", "error"],
  ALIGNED: ["Aligned", "ok"],
  NOT_ALIGNED: ["Not aligned", "error"],
  PRESENT: ["Present", "error"],
  ABSENT: ["None found", "ok"],
};

export const TICKET_STATUS = {
  OPEN: { label: "Open", tone: "warn" },
  ASSIGNED: { label: "Assigned", tone: "pending" },
  RESOLVED: { label: "Resolved", tone: "ok" },
};

export const WORKSPACE_ROLES = {
  OWNER: "Owner",
  ADMIN: "Admin",
  MEMBER: "Member",
};

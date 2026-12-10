const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000/api";
const SESSION_KEY = "tracelink.session";

// ---- Session storage -------------------------------------------------------
// The API issues a bearer token that expires after 24 hours. It is kept in
// localStorage so a reload or new tab stays signed in until it expires.

let session = readStoredSession();
let onUnauthorized = () => {};

function readStoredSession() {
  try {
    const saved = JSON.parse(localStorage.getItem(SESSION_KEY));
    if (saved?.token && new Date(saved.expiresAt) > new Date()) return saved;
  } catch {
    // Storage unavailable or corrupt: start signed out.
  }
  return null;
}

function storeSession(next) {
  session = next;
  try {
    if (next) localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage unavailable: the session still lives in memory for this tab.
  }
}

export function hasSession() {
  return Boolean(session);
}

// After a password reset every server session is revoked; forget this one too.
export function clearLocalSession() {
  storeSession(null);
}

// App registers this so any 401 sends the person back to sign-in.
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

// ---- Request helper ----------------------------------------------------------

export class ApiError extends Error {
  constructor(message, status, data = null, { retryAfter = null } = {}) {
    super(message);
    this.status = status;
    // D-10 error envelope: { error, code?, correlationId?, ...details }.
    this.code = data?.code ?? null;
    this.correlationId = data?.correlationId ?? null;
    this.retryAfter = retryAfter;
    this.data = data; // the API's JSON body, e.g. { error, jobId } on a queue failure
  }
}

// Routes where 401 means "wrong credentials", not "session expired".
// Archive and delete also re-check the current password (added 20261207).
const CREDENTIAL_CHECKS = ["/auth/login", "/auth/me/password", "/auth/me/archive"];
const isCredentialCheck = (path, method) =>
  CREDENTIAL_CHECKS.some((route) => path.startsWith(route)) || (method === "DELETE" && path === "/auth/me");

async function request(path, { method = "GET", body, form, raw = false, okStatuses = [], headers: extraHeaders = {} } = {}) {
  const headers = { ...extraHeaders };
  if (session) headers.Authorization = `Bearer ${session.token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new ApiError(
      `TraceLink can't reach the API at ${API_BASE_URL}. Check that the API is running, then try again.`,
      0
    );
  }

  if (raw && response.ok) return response;
  if (response.status === 204) return null;

  let data = null;
  try {
    data = await response.json();
  } catch {
    // Non-JSON body; fall through to the status-based message below.
  }

  // D-10: a 401 on a request that carried a password usually means "wrong
  // password" (keep the form); REAUTHENTICATION_REQUIRED or any other 401
  // means the session is no longer valid.
  const confirmsPassword = isCredentialCheck(path, method) || typeof body?.password === "string";
  if (response.status === 401 && session && (data?.code === "REAUTHENTICATION_REQUIRED" || !confirmsPassword)) {
    storeSession(null);
    onUnauthorized();
  }

  if (!response.ok && !okStatuses.includes(response.status)) {
    const fallback =
      response.status === 403
        ? "You don't have access to this."
        : `The request failed (HTTP ${response.status}).`;
    let message = data?.error || fallback;
    const retryAfter = Number(response.headers.get("Retry-After")) || null;
    if (response.status === 429 && retryAfter) message += ` Try again in ${retryAfter} seconds.`;
    // Server faults carry a reference people can quote to support.
    const reference = data?.correlationId || response.headers.get("X-Request-Id");
    if (response.status >= 500 && reference) message += ` (Reference: ${reference})`;
    throw new ApiError(message, response.status, data, { retryAfter });
  }
  return data;
}

// ---- Accounts ------------------------------------------------------------

export async function signIn(email, password) {
  const data = await request("/auth/login", { method: "POST", body: { email, password } });
  storeSession({ token: data.token, expiresAt: data.expiresAt });
  return getCurrentAccount();
}

export async function register({ fullName, email, password }) {
  await request("/auth/register", { method: "POST", body: { fullName, email, password } });
  return signIn(email, password);
}

export async function getCurrentAccount() {
  const data = await request("/auth/me");
  return data.account;
}

export async function signOut() {
  try {
    if (session) await request("/auth/logout", { method: "POST" });
  } finally {
    storeSession(null);
  }
}

// ---- Workspaces ----------------------------------------------------------

export async function listWorkspaces() {
  const data = await request("/workspaces");
  return data.workspaces;
}

export async function createWorkspace(name, { description = "", teamName = "" } = {}) {
  const data = await request("/workspaces", {
    method: "POST",
    body: { name, description: description || null, teamName: teamName || null },
  });
  return data.workspace;
}

// Owner only (SRS FR-2.4). Send only the fields that change.
export async function updateWorkspace(workspaceId, fields) {
  const data = await request(`/workspaces/${workspaceId}`, { method: "PATCH", body: fields });
  return data.workspace;
}

// Owner only (SRS FR-2.6). Archived workspaces are read-only until restored.
export async function archiveWorkspace(workspaceId) {
  const data = await request(`/workspaces/${workspaceId}/archive`, { method: "POST" });
  return data.workspace;
}

// D-08: restoring needs the owner's password and the exact archivedAt value
// the server returned (409 WORKSPACE_STATE_CHANGED if it moved on).
export async function restoreWorkspace(workspaceId, { password, expectedArchivedAt }) {
  const data = await request(`/workspaces/${workspaceId}/restore`, {
    method: "POST",
    body: { password, expectedArchivedAt },
  });
  return data.workspace;
}

// D-07: owner-only member permission toggles; send only the flags that change.
export async function updateWorkspacePermissions(workspaceId, flags) {
  const data = await request(`/workspaces/${workspaceId}/permissions`, { method: "PATCH", body: flags });
  return data.workspace;
}

// Owner only; refused while other members remain. confirmName must match exactly.
export function deleteWorkspace(workspaceId, confirmName) {
  return request(`/workspaces/${workspaceId}`, { method: "DELETE", body: { confirmName } });
}

// Owner only (SRS FR-2.3). The former owner becomes a member.
export function transferWorkspace(workspaceId, userId, password) {
  return request(`/workspaces/${workspaceId}/transfer`, { method: "POST", body: { userId, password } });
}

// Owners and admins only; members get 403. Each entry: { userId, fullName, role }.
export async function listWorkspaceMembers(workspaceId) {
  const data = await request(`/workspaces/${workspaceId}/members`);
  return data.members;
}


export function updateWorkspaceMember(workspaceId, userId, role) {
  return request(`/workspaces/${workspaceId}/members/${userId}`, {
    method: "PATCH",
    body: { role },
  });
}

export function removeWorkspaceMember(workspaceId, userId) {
  return request(`/workspaces/${workspaceId}/members/${userId}`, { method: "DELETE" });
}

// SRS FR-2.2: target is { email } or { inviteeId }. Returns { invitation, token, emailed }.
export function createInvitation(workspaceId, target) {
  return request(`/workspaces/${workspaceId}/invitations`, { method: "POST", body: target });
}

export function revokeInvitation(workspaceId, inviteId) {
  return request(`/workspaces/${workspaceId}/invitations/${inviteId}`, { method: "DELETE" });
}

export function acceptInvitation(token) {
  return request("/workspace-invitations/accept", { method: "POST", body: { token } });
}

// D-09: `restart` opens a new review round for someone who already completed one.
export function assignResult(workspaceId, resultId, assigneeId, { restart = false } = {}) {
  return request(`/workspaces/${workspaceId}/results/${resultId}/assignment`, {
    method: "PUT",
    body: { assigneeId, ...(restart && { restart: true }) },
  });
}

export function unassignResult(workspaceId, resultId) {
  return request(`/workspaces/${workspaceId}/results/${resultId}/assignment`, { method: "DELETE" });
}

// Assignment history for one result (managers see all rounds, assignees their own).
export async function listResultAssignments(workspaceId, resultId) {
  const data = await request(`/workspaces/${workspaceId}/results/${resultId}/assignment`);
  return data.assignments;
}

// D-09: status is OPEN | COMPLETED | CANCELLED | ALL (server default: open and completed).
export async function listMyAssignments(status = "ALL") {
  const data = await request(`/review-assignments?status=${status}`);
  return data.assignments;
}

// ---- Account settings ------------------------------------------------------

export async function updateProfile(fullName) {
  const data = await request("/auth/me", { method: "PATCH", body: { fullName } });
  return data.account;
}

// A successful change revokes every session, including this one.
export async function changePassword(currentPassword, newPassword) {
  await request("/auth/me/password", { method: "PATCH", body: { currentPassword, newPassword } });
  storeSession(null);
}

// SRS FR-1.6: deactivates the account and ends every session.
export async function archiveAccount(password) {
  await request("/auth/me/archive", { method: "POST", body: { password } });
  storeSession(null);
}

// SRS FR-1.7: refused (409, data.workspaces) while the account owns a shared workspace.
export async function deleteAccount(password) {
  await request("/auth/me", { method: "DELETE", body: { password, confirm: "DELETE" } });
  storeSession(null);
}

// SRS FR-1.4. The answer is the same whether or not the email has an account.
export function requestPasswordReset(email) {
  return request("/auth/password-reset/request", { method: "POST", body: { email } });
}

export function confirmPasswordReset(token, newPassword) {
  return request("/auth/password-reset/confirm", { method: "POST", body: { token, newPassword } });
}

// ---- Batches and scans ---------------------------------------------------

// workspaceId null uploads to the personal space; a blank keyword skips AI evaluation.
export function createBatch(file, workspaceId = null, targetKeyword = "") {
  const form = new FormData();
  form.append("file", file);
  if (workspaceId) form.append("workspaceId", String(workspaceId));
  if (targetKeyword.trim()) form.append("targetKeyword", targetKeyword.trim());
  return request("/batches", { method: "POST", form });
}

// Uploaded batches that were never scanned (UC-02 "save for later"). Returns { batches }.
export function listSavedBatches() {
  return request("/batches/saved");
}

export function startBatchScan(batchId) {
  return request(`/batches/${batchId}/scan`, { method: "POST" });
}

export function listJobs({ page = 1, pageSize = 20, status = "" } = {}) {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (status) params.set("status", status);
  return request(`/jobs?${params}`);
}

export function retryJob(jobId) {
  return request(`/jobs/${jobId}/retry`, { method: "POST" });
}

// D-06 cohort analytics for up to 15 job IDs the account can open. Jobs it
// can't open come back in unavailableJobIds instead of failing the request.
export function getCohortAnalytics(jobIds) {
  return request(`/jobs/analytics?jobIds=${jobIds.slice(0, 15).join(",")}`);
}

// D-05 selective re-check. The preview says which URLs a re-check would scan
// (stale, failed or unsuitable), which are still fresh, and why it may be
// blocked. Administrators use the /admin variant for any job.
export function getRevalidationPreview(jobId, { urlId, admin = false } = {}) {
  const query = urlId ? `?urlId=${encodeURIComponent(urlId)}` : "";
  return request(`${admin ? "/admin" : ""}/jobs/${jobId}/revalidation${query}`);
}

export function revalidateJob(jobId, { urlId, admin = false } = {}) {
  return request(`${admin ? "/admin" : ""}/jobs/${jobId}/revalidate`, {
    method: "POST",
    body: urlId ? { urlId } : {},
  });
}

export function getJobDiagnostics(jobId) {
  return request(`/jobs/${jobId}/diagnostics`);
}

export function getResult(resultId) {
  return request(`/results/${resultId}`);
}

export function submitReview(resultId, { decision, reason, overrideStatus }) {
  return request(`/results/${resultId}/reviews`, {
    method: "POST",
    body: { decision, reason, ...(decision === "OVERRIDDEN" ? { overrideStatus } : {}) },
  });
}

// ---- Support and operations ------------------------------------------------

// SRS FR-8.2: issueType, severity and an optional workspaceId (added 20261207).
export function createTicket(subject, description, { issueType = "OTHER", severity = "MEDIUM", workspaceId = null } = {}) {
  return request("/support/tickets", { method: "POST", body: { subject, description, issueType, severity, workspaceId } });
}

function ticketPage(path, beforeId, limit = 20) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (beforeId) params.set("beforeId", String(beforeId));
  return request(`${path}?${params}`);
}

export function listMyTickets(beforeId) {
  return ticketPage("/support/tickets", beforeId);
}

export function listSupportQueue(beforeId, limit) {
  return ticketPage("/support/queue", beforeId, limit);
}

export function assignTicket(ticketId, assigneeId) {
  return request(`/support/queue/${ticketId}/assignment`, { method: "PATCH", body: { assigneeId } });
}

export function resolveTicket(ticketId, resolution) {
  return request(`/support/queue/${ticketId}/resolution`, { method: "PATCH", body: { resolution } });
}

// SRS FR-8.2: support staff hand a ticket to ADMIN or OPERATOR with evidence.
export function escalateTicket(ticketId, toRole, note) {
  return request(`/support/queue/${ticketId}/escalation`, { method: "PATCH", body: { toRole, note } });
}

// ADMIN and OPERATOR: tickets escalated to the caller's own role.
export function listEscalations(beforeId, limit) {
  return ticketPage("/support/escalations", beforeId, limit);
}

// ADR 084: a Platform Operator escalates their own administrative or critical
// technical incident straight to System Administrators. One UUID v4 key per
// incident: a retry with the same key returns the same ticket (200), a new
// incident needs a new key, and a reused key with other details is 409
// IDEMPOTENCY_CONFLICT.
export function createDirectEscalation({ subject, description, issueType, severity = "MEDIUM", note, workspaceId = null }, key) {
  return request("/support/tickets/direct-escalation", {
    method: "POST",
    headers: { "Idempotency-Key": key },
    body: { subject, description, issueType, severity, note, workspaceId },
  });
}

export function newIdempotencyKey() {
  return crypto.randomUUID();
}

export function resolveEscalation(ticketId, resolution) {
  return request(`/support/escalations/${ticketId}/resolution`, { method: "PATCH", body: { resolution } });
}

// ---- Administrator users and integrity (internal ADMIN role) -----------------

// SRS FR-8.4. Returns { users, nextCursor, counts }.
export function listAdminUsers({ q = "", role = "", status = "", cursor = null, limit = 25 } = {}) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (q) params.set("q", q);
  if (role) params.set("role", role);
  if (status) params.set("status", status);
  if (cursor) params.set("cursor", String(cursor));
  return request(`/admin/users?${params}`);
}

// D-02: role and status edits need the administrator's own password.
export async function updateAdminUser(userId, fields, password) {
  const data = await request(`/admin/users/${userId}`, { method: "PATCH", body: { ...fields, password } });
  return data.user;
}

// SRS FR-8.6. Read-only checks; returns { checkedAt, durationMs, results }.
export function runIntegrityCheck() {
  return request("/admin/integrity");
}

// ---- Administrator job inspection (internal ADMIN role, read-only) ---------

// Newest first. Returns { jobs, nextBeforeId }; pass nextBeforeId back for the next page.
export function listAdminJobs({ jobId = "", status = "", beforeId = null, limit = 20 } = {}) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (jobId) params.set("jobId", String(jobId));
  if (status) params.set("status", status);
  if (beforeId) params.set("beforeId", String(beforeId));
  return request(`/admin/jobs?${params}`);
}

export function getAdminJobDiagnostics(jobId) {
  return request(`/admin/jobs/${jobId}/diagnostics`);
}

// D-05: administrators retry a failed job or re-check a finished one for any account.
export function retryAdminJob(jobId) {
  return request(`/admin/jobs/${jobId}/retry`, { method: "POST" });
}

// ---- System logs (internal ADMIN and OPERATOR roles, read-only) ---------------
// Both calls answer { configured, connected } so the screen can explain a
// missing or unreachable MongoDB instead of failing.

export function getLogSummary() {
  return request("/logs/summary");
}

// Newest first. Returns { events, nextBefore }; pass nextBefore back as `before` for older events.
export function listLogs(collection, { before = "", limit = 25, ...filters } = {}) {
  const params = new URLSearchParams({ limit: String(limit) });
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, String(value));
  if (before) params.set("before", before);
  return request(`/logs/${collection}?${params}`);
}

// 200 = healthy, 503 = degraded (both carry a report); 403 = not internal support.
export function getHealth() {
  return request("/operations/health", { okStatuses: [503] });
}

function buildFilterParams(filters = {}) {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.finding) params.set("finding", filters.finding);
  if (filters.ai) params.set("ai", filters.ai);
  if (filters.q) params.set("q", filters.q);
  return params;
}

export function getJobResults(jobId, filters = {}) {
  const query = buildFilterParams(filters).toString();
  return request(`/jobs/${jobId}/results${query ? `?${query}` : ""}`);
}

// Downloads the scan report as CSV or XLSX. `filters` limits the export to the
// rows currently shown (same filter object used for getJobResults).
export async function downloadJobExport(jobId, format, filters = {}) {
  const params = buildFilterParams(filters);
  params.set("format", format);

  const response = await request(`/jobs/${jobId}/export?${params.toString()}`, { raw: true });
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `tracelink-job-${jobId}.${format}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// ---- Fresh links (cache) -----------------------------------------------------
// Personal scope unless a workspaceId is given. state: "fresh" | "stale" | "all".

export function listFreshLinks({ workspaceId = null, state = "fresh", q = "", cursor = null, limit = 25 } = {}) {
  const params = new URLSearchParams({ state, limit: String(limit) });
  if (workspaceId) params.set("workspaceId", String(workspaceId));
  if (q) params.set("q", q);
  if (cursor) params.set("cursor", String(cursor));
  return request(`/cache?${params}`);
}

// Marks fresh links stale so the next scan checks them, their structure and the AI evaluation again.
export function markLinksStale(recordIds) {
  return request("/cache/stale", { method: "POST", body: { recordIds } });
}
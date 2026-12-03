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

// App registers this so any 401 sends the person back to sign-in.
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

// ---- Request helper ----------------------------------------------------------

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.status = status;
    this.data = data; // the API's JSON body, e.g. { error, jobId } on a queue failure
  }
}

// Routes where 401 means "wrong credentials", not "session expired".
const CREDENTIAL_CHECKS = ["/auth/login", "/auth/me/password"];

async function request(path, { method = "GET", body, form, raw = false, okStatuses = [] } = {}) {
  const headers = {};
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

  if (response.status === 401 && session && !CREDENTIAL_CHECKS.some((route) => path.startsWith(route))) {
    storeSession(null);
    onUnauthorized();
  }

  if (raw && response.ok) return response;
  if (response.status === 204) return null;

  let data = null;
  try {
    data = await response.json();
  } catch {
    // Non-JSON body; fall through to the status-based message below.
  }

  if (!response.ok && !okStatuses.includes(response.status)) {
    const fallback =
      response.status === 403
        ? "You don't have access to this."
        : `The request failed (HTTP ${response.status}).`;
    throw new ApiError(data?.error || fallback, response.status, data);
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

export async function createWorkspace(name) {
  const data = await request("/workspaces", { method: "POST", body: { name } });
  return data.workspace;
}

// Owners and admins only; members get 403. Each entry: { userId, fullName, role }.
export async function listWorkspaceMembers(workspaceId) {
  const data = await request(`/workspaces/${workspaceId}/members`);
  return data.members;
}

export function addWorkspaceMember(workspaceId, userId, role) {
  return request(`/workspaces/${workspaceId}/members`, {
    method: "POST",
    body: { userId, role },
  });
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

export function createInvitation(workspaceId, inviteeId) {
  return request(`/workspaces/${workspaceId}/invitations`, { method: "POST", body: { inviteeId } });
}

export function revokeInvitation(workspaceId, inviteId) {
  return request(`/workspaces/${workspaceId}/invitations/${inviteId}`, { method: "DELETE" });
}

export function acceptInvitation(token) {
  return request("/workspace-invitations/accept", { method: "POST", body: { token } });
}

export function assignResult(workspaceId, resultId, assigneeId) {
  return request(`/workspaces/${workspaceId}/results/${resultId}/assignment`, {
    method: "PUT",
    body: { assigneeId },
  });
}

export function unassignResult(workspaceId, resultId) {
  return request(`/workspaces/${workspaceId}/results/${resultId}/assignment`, { method: "DELETE" });
}

export async function listMyAssignments() {
  const data = await request("/review-assignments");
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

// ---- Batches and scans ---------------------------------------------------

// workspaceId null uploads to the personal space; a blank keyword skips AI evaluation.
export function createBatch(file, workspaceId = null, targetKeyword = "") {
  const form = new FormData();
  form.append("file", file);
  if (workspaceId) form.append("workspaceId", String(workspaceId));
  if (targetKeyword.trim()) form.append("targetKeyword", targetKeyword.trim());
  return request("/batches", { method: "POST", form });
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

export function createTicket(subject, description) {
  return request("/support/tickets", { method: "POST", body: { subject, description } });
}

function ticketPage(path, beforeId) {
  const params = new URLSearchParams({ limit: "20" });
  if (beforeId) params.set("beforeId", String(beforeId));
  return request(`${path}?${params}`);
}

export function listMyTickets(beforeId) {
  return ticketPage("/support/tickets", beforeId);
}

export function listSupportQueue(beforeId) {
  return ticketPage("/support/queue", beforeId);
}

export function assignTicket(ticketId, assigneeId) {
  return request(`/support/queue/${ticketId}/assignment`, { method: "PATCH", body: { assigneeId } });
}

export function resolveTicket(ticketId, resolution) {
  return request(`/support/queue/${ticketId}/resolution`, { method: "PATCH", body: { resolution } });
}

// ---- Administrator job inspection (internal ADMIN role, read-only) ---------

// Newest first. Returns { jobs, nextBeforeId }; pass nextBeforeId back for the next page.
export function listAdminJobs({ jobId = "", status = "", beforeId = null } = {}) {
  const params = new URLSearchParams({ limit: "20" });
  if (jobId) params.set("jobId", String(jobId));
  if (status) params.set("status", status);
  if (beforeId) params.set("beforeId", String(beforeId));
  return request(`/admin/jobs?${params}`);
}

export function getAdminJobDiagnostics(jobId) {
  return request(`/admin/jobs/${jobId}/diagnostics`);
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
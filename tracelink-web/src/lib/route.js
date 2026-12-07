import { useSyncExternalStore } from "react";

// Page links in the address bar, as a hash so no server setup is needed:
//   #/overview, #/workspaces, #/admin-jobs, ...  one screen each
//   #/results/13                                 the scan results for job 13
// Refresh keeps the screen, Back and Forward move between screens, and a scan
// link can be shared. Role checks stay in App (canOpenPage) and the API.

let lastJobId = null; // so "Scan results" in the menu reopens the last scan

export function parseRoute(hash) {
  // Emailed links add a query (#/workspaces?invite=..., #/reset-password?token=...);
  // it never changes which page opens.
  const path = hash.replace(/^#\/?/, "").split("?")[0];
  const [page = "overview", id] = path.split("/").filter(Boolean);
  const jobId = page === "results" && /^[1-9][0-9]{0,9}$/.test(id ?? "") ? Number(id) : null;
  if (jobId) lastJobId = jobId;
  return { page, jobId };
}

function subscribe(onChange) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

const readHash = () => window.location.hash;

export function useRoute() {
  return parseRoute(useSyncExternalStore(subscribe, readHash));
}

export function navigate(page, jobId = null) {
  const id = page === "results" ? jobId ?? lastJobId : null;
  const next = id ? `#/results/${id}` : `#/${page}`;
  if (window.location.hash !== next) window.location.hash = next;
}

// After a deliberate sign-out the next person starts at Overview.
// A 43-character code from an emailed link's query, or "".
function readCode(hash, name) {
  const query = hash.split("?")[1] ?? "";
  const code = new URLSearchParams(query).get(name) ?? "";
  return /^[A-Za-z0-9_-]{43}$/.test(code) ? code : "";
}

// The emailed password-reset link is #/reset-password?token=... (SRS FR-1.4).
export function readResetToken(hash) {
  return readCode(hash, "token");
}

// The emailed workspace invitation is #/workspaces?invite=... (SRS FR-2.2).
export function readInviteCode(hash) {
  return readCode(hash, "invite");
}

export function clearRoute() {
  lastJobId = null;
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

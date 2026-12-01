import { useSyncExternalStore } from "react";

// Page links in the address bar, as a hash so no server setup is needed:
//   #/overview, #/workspaces, #/admin-jobs, ...  one screen each
//   #/results/13                                 the scan results for job 13
// Refresh keeps the screen, Back and Forward move between screens, and a scan
// link can be shared. Role checks stay in App (canOpenPage) and the API.

let lastJobId = null; // so "Scan results" in the menu reopens the last scan

export function parseRoute(hash) {
  const [page = "overview", id] = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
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
export function clearRoute() {
  lastJobId = null;
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

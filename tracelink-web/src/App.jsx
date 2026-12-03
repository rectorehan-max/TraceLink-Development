import { useCallback, useEffect, useState } from "react";

import Sidebar from "./components/Sidebar";
import TopBar from "./components/TopBar";

import SignIn from "./pages/SignIn";
import Overview from "./pages/Overview";
import NewScan from "./pages/NewScan";
import ScanHistory from "./pages/ScanHistory";
import ScanResults from "./pages/ScanResults";
import ManualReview from "./pages/ManualReview";
import Workspace from "./pages/Workspace";
import Support from "./pages/Support";
import SupportQueue from "./pages/SupportQueue";
import Health from "./pages/Health";
import AdminJobs from "./pages/AdminJobs";
import Logs from "./pages/Logs";
import Account from "./pages/Account";
import Reports from "./pages/Reports";
import Analytics from "./pages/Analytics";
import FreshLinks from "./pages/FreshLinks";

import {
  createBatch,
  getCurrentAccount,
  hasSession,
  listWorkspaces,
  setUnauthorizedHandler,
  signOut,
  startBatchScan,
} from "./services/api";
import { PAGE_LABELS, canOpenPage } from "./lib/nav";
import { clearRoute, navigate, useRoute } from "./lib/route";

import "./App.css";


function App() {
  const [authState, setAuthState] = useState(hasSession() ? "checking" : "signed-out");
  const [account, setAccount] = useState(null);
  const [authNotice, setAuthNotice] = useState("");

  const [workspaces, setWorkspaces] = useState([]);
  const [workspacesError, setWorkspacesError] = useState("");
  const [scopeId, setScopeId] = useState(null); // null = personal space

  // The screen and open scan live in the address bar (#/results/13), so
  // refresh, Back/Forward and shared links all work.
  const route = useRoute();
  const page = PAGE_LABELS[route.page] ? route.page : "overview";
  const currentJobId = route.jobId;
  const [isScanning, setIsScanning] = useState(false);
  const [navOpen, setNavOpen] = useState(false);

  const resetToSignedOut = useCallback((notice = "") => {
    setAccount(null);
    setAuthState("signed-out");
    setAuthNotice(notice);
    setWorkspaces([]);
    setScopeId(null);
    // The address is kept, so after an expired session the person signs in
    // and lands back where they were. A deliberate sign-out clears it.
  }, []);

  // Any 401 from the API (expired or revoked session) lands here.
  useEffect(() => {
    setUnauthorizedHandler(() => resetToSignedOut("Your session ended. Sign in again to continue."));
  }, [resetToSignedOut]);

  // Restore a saved session on load.
  useEffect(() => {
    if (authState !== "checking") return;
    getCurrentAccount()
      .then((current) => {
        setAccount(current);
        setAuthState("signed-in");
      })
      .catch((err) => resetToSignedOut(err.status === 401 ? "" : err.message));
  }, [authState, resetToSignedOut]);

  const refreshWorkspaces = useCallback(() => {
    return listWorkspaces()
      .then((list) => {
        setWorkspaces(list);
        setWorkspacesError("");
        return list;
      })
      .catch((err) => {
        setWorkspacesError(err.message);
        return [];
      });
  }, []);

  const accountId = account?.id;

  useEffect(() => {
    if (accountId) refreshWorkspaces();
  }, [accountId, refreshWorkspaces]);

  // Only decides which screens to show; support routes are enforced by the API.
  const internalRole = account?.internalRole ?? "USER";

  function handleSignedIn(current) {
    setAccount(current);
    setAuthState("signed-in");
    setAuthNotice("");
  }

  async function handleSignOut() {
    try {
      await signOut();
    } finally {
      clearRoute();
      resetToSignedOut("You're signed out.");
    }
  }

  const activeWorkspace = workspaces.find((workspace) => workspace.id === scopeId) || null;

  async function handleStartScan(file, workspace, keyword) {
    setIsScanning(true);
    try {
      const batch = await createBatch(file, workspace?.id ?? null, keyword);
      // The upload reply counts usable rows. With none, the scan request would
      // fail with "No eligible URLs", so explain the file instead.
      if (batch.validCount === 0) {
        throw new Error(
          `None of the ${batch.totalUrls} row${batch.totalUrls === 1 ? "" : "s"} in ${batch.fileName} has a usable URL, ` +
            "so there's nothing to scan. Check that the URL column holds full addresses such as https://example.com, then upload the file again."
        );
      }
      let scan;
      try {
        scan = await startBatchScan(batch.batchId);
      } catch (err) {
        // The queue can be down after the job is created (503 with a jobId).
        // Open that failed job, which offers Retry, instead of inviting a
        // second upload of the same file.
        if (err.data?.jobId) {
          openJob(err.data.jobId);
          return;
        }
        throw err;
      }
      openJob(scan.jobId);
    } finally {
      setIsScanning(false);
    }
  }

  function goTo(nextPage) {
    navigate(nextPage);
    setNavOpen(false);
    window.scrollTo({ top: 0 });
  }

  function openJob(jobId) {
    navigate("results", jobId);
    setNavOpen(false);
    window.scrollTo({ top: 0 });
  }

  if (authState === "checking") {
    return (
      <div className="boot" role="status">
        <span className="boot-mark" aria-hidden="true" />
        Restoring your session…
      </div>
    );
  }

  if (authState === "signed-out") {
    return <SignIn notice={authNotice} onSignedIn={handleSignedIn} />;
  }

  const currentPage = canOpenPage(page, internalRole) ? page : "overview";

  function renderPage() {
    switch (currentPage) {
      case "new-scan":
        return (
          <NewScan
            workspaces={workspaces}
            defaultWorkspace={activeWorkspace}
            isScanning={isScanning}
            onStartScan={handleStartScan}
            onManageWorkspaces={() => goTo("workspaces")}
          />
        );
      case "history":
        return <ScanHistory onOpenJob={openJob} onNewScan={() => goTo("new-scan")} />;
      case "results":
        return (
          <ScanResults
            key={currentJobId ?? "none"}
            jobId={currentJobId}
            workspaces={workspaces}
            onOpenJob={openJob}
            onNewScan={() => goTo("new-scan")}
          />
        );
      case "review":
        return <ManualReview workspaces={workspaces} onOpenJob={openJob} />;
      case "workspaces":
        return (
          <Workspace
            account={account}
            workspaces={workspaces}
            loadError={workspacesError}
            activeWorkspace={activeWorkspace}
            onSelectWorkspace={setScopeId}
            onRefresh={refreshWorkspaces}
          />
        );
      case "support":
        return <Support />;
      case "support-queue":
        return <SupportQueue account={account} />;
      case "health":
        return <Health />;
      case "admin-jobs":
        return <AdminJobs />;
      case "account":
        return (
          <Account
            account={account}
            onAccountChange={setAccount}
            onPasswordChanged={() => resetToSignedOut("Password changed. Sign in with your new password.")}
          />
        );
      case "reports":
        return <Reports onNewScan={() => goTo("new-scan")} onOpenJob={openJob} />;
      case "analytics":
        return <Analytics />;
      case "logs":
        return <Logs />;
      case "fresh-links":
        return (
          <FreshLinks
            key={activeWorkspace?.id ?? "personal"}
            activeWorkspace={activeWorkspace}
            onOpenJob={openJob}
          />
        );
      default:
        return (
          <Overview
            account={account}
            activeWorkspace={activeWorkspace}
            onNewScan={() => goTo("new-scan")}
            onOpenJob={openJob}
            onViewHistory={() => goTo("history")}
          />
        );
    }
  }

  return (
    <div className={`app-shell${navOpen ? " nav-open" : ""}`}>
      <Sidebar
        internalRole={internalRole}
        account={account}
        page={currentPage}
        workspaces={workspaces}
        activeWorkspace={activeWorkspace}
        onNavigate={goTo}
        onSelectWorkspace={setScopeId}
        onSignOut={handleSignOut}
        onClose={() => setNavOpen(false)}
      />
      {navOpen && <div className="scrim" onClick={() => setNavOpen(false)} aria-hidden="true" />}

      <div className="main-area">
        <TopBar
          page={currentPage}
          activeWorkspace={activeWorkspace}
          onOpenNav={() => setNavOpen(true)}
          onNewScan={() => goTo("new-scan")}
        />
        <main className="content" id="main" tabIndex={-1}>
          {renderPage()}
        </main>
      </div>
    </div>
  );
}

export default App;

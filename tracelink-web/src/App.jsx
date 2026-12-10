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
import Legal from "./pages/Legal";
import FreshLinks from "./pages/FreshLinks";
import AdminUsers from "./pages/AdminUsers";
import Integrity from "./pages/Integrity";
import Escalations from "./pages/Escalations";
import ResetPassword from "./pages/ResetPassword";

import {
  createBatch,
  getCurrentAccount,
  clearLocalSession,
  hasSession,
  listWorkspaces,
  setUnauthorizedHandler,
  signOut,
  startBatchScan,
} from "./services/api";
import { PAGE_LABELS, canOpenPage, homePageFor } from "./lib/nav";
import { clearRoute, navigate, readResetToken, useRoute } from "./lib/route";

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
  const page = PAGE_LABELS[route.page] ? route.page : null;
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

  // UC-02 step 1-2: upload and check the file. The batch is stored, not scanned.
  function handlePrepare(file, workspace, keyword) {
    return createBatch(file, workspace?.id ?? null, keyword);
  }

  // UC-02 step 3-4: start the scan of a prepared (or saved) batch.
  async function handleScanBatch(batchId) {
    setIsScanning(true);
    try {
      let scan;
      try {
        scan = await startBatchScan(batchId);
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

  // The emailed reset link (SRS FR-1.4) works whether or not someone is signed in here.
  if (route.page.startsWith("reset-password")) {
    return (
      <ResetPassword
        token={readResetToken(window.location.hash)}
        onDone={(notice) => {
          // D-01: a successful reset revokes every session, so forget this one too.
          if (notice) clearLocalSession();
          clearRoute();
          resetToSignedOut(notice);
        }}
      />
    );
  }

  if (authState === "signed-out") {
    // The Terms of Use and Privacy Policy open without an account (sign-up links to them).
    if (route.page === "terms" || route.page === "privacy") return <Legal doc={route.page} standalone />;
    return <SignIn notice={authNotice} onSignedIn={handleSignedIn} />;
  }

  // A page outside this actor's use cases (or no page) opens their own home.
  const currentPage = page && canOpenPage(page, internalRole) ? page : homePageFor(internalRole);

  function renderPage() {
    switch (currentPage) {
      case "new-scan":
        return (
          <NewScan
            // Archived workspaces are read-only (SRS FR-2.6), so they can't take a new scan.
            // D-07: also leave out workspaces where the owner turned off member scanning.
            workspaces={workspaces.filter((workspace) => workspace.status !== "ARCHIVED" && workspace.capabilities?.submitScans !== false)}
            defaultWorkspace={
              activeWorkspace?.status === "ARCHIVED" || activeWorkspace?.capabilities?.submitScans === false ? null : activeWorkspace
            }
            isScanning={isScanning}
            onPrepare={handlePrepare}
            onScanBatch={handleScanBatch}
            onViewSaved={() => goTo("history")}
            onManageWorkspaces={() => goTo("workspaces")}
          />
        );
      case "history":
        return (
          <ScanHistory onOpenJob={openJob} onNewScan={() => goTo("new-scan")} onScanBatch={handleScanBatch} workspaces={workspaces} />
        );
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
        return <ManualReview account={account} workspaces={workspaces} onOpenJob={openJob} />;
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
        return <Support workspaces={workspaces} />;
      case "report-incident":
        return <Support key="report" workspaces={workspaces} mode="report" />;
      case "my-tickets":
        return <Support key="tickets" workspaces={workspaces} mode="tickets" />;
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
            onOpenSupport={() => goTo("support")}
            onAccountClosed={(notice) => {
              clearRoute();
              resetToSignedOut(notice);
            }}
          />
        );
      case "reports":
        return <Reports onNewScan={() => goTo("new-scan")} onOpenJob={openJob} />;
      case "analytics":
        return <Analytics account={account} />;
      case "terms":
      case "privacy":
        return <Legal doc={currentPage} />;
      case "admin-users":
        return <AdminUsers account={account} />;
      case "integrity":
        return <Integrity />;
      case "escalations":
        return <Escalations />;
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
          onNewScan={canOpenPage("new-scan", internalRole) ? () => goTo("new-scan") : null}
        />
        <main className="content" id="main" tabIndex={-1}>
          {renderPage()}
        </main>
      </div>
    </div>
  );
}

export default App;

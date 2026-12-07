import { ChevronRight, Menu, Plus } from "lucide-react";

import { PAGE_LABELS } from "../lib/nav";

function TopBar({ page, activeWorkspace, onOpenNav, onNewScan }) {
  return (
    <header className="topbar">
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <button type="button" className="icon-button menu-button" onClick={onOpenNav} aria-label="Open menu">
        <Menu size={20} />
      </button>

      <nav className="breadcrumb" aria-label="You are here">
        <span>{activeWorkspace ? activeWorkspace.name : "Personal"}</span>
        <ChevronRight size={14} aria-hidden="true" />
        <strong aria-current="page">{PAGE_LABELS[page] ?? "Overview"}</strong>
      </nav>

      {onNewScan && page !== "new-scan" && (
        <button type="button" className="button button-primary topbar-action" onClick={onNewScan}>
          <Plus size={16} aria-hidden="true" />
          New scan
        </button>
      )}
    </header>
  );
}

export default TopBar;

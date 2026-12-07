import { useId } from "react";

import { ChevronsUpDown, LogOut, ScrollText, ShieldCheck, X } from "lucide-react";

import BrandMark from "./BrandMark";

import { NAV_GROUPS, canOpenPage } from "../lib/nav";

function initials(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

function Sidebar({
  internalRole = "USER",
  account,
  page,
  workspaces,
  activeWorkspace,
  onNavigate,
  onSelectWorkspace,
  onSignOut,
  onClose,
}) {
  const scopeId = useId();

  return (
    <aside className="sidebar" aria-label="Main navigation">
      <div className="sidebar-top">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <BrandMark />
          </span>
          <span className="brand-copy">
            <strong>TraceLink</strong>
            <small>SEO URL validation</small>
          </span>
          <button type="button" className="icon-button sidebar-close" onClick={onClose} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>

        <div className="scope">
          <label htmlFor={scopeId} className="scope-label">
            Workspace
          </label>
          <div className="scope-control">
            <span className={`scope-mono${activeWorkspace ? " is-team" : ""}`} aria-hidden="true">
              {activeWorkspace ? initials(activeWorkspace.name) : initials(account?.fullName)}
            </span>
            <select
              id={scopeId}
              value={activeWorkspace?.id ?? ""}
              onChange={(event) => onSelectWorkspace(event.target.value ? Number(event.target.value) : null)}
            >
              <option value="">Personal</option>
              {workspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>
                  {workspace.name}
                  {workspace.status === "ARCHIVED" ? " (archived)" : ""}
                </option>
              ))}
            </select>
            <ChevronsUpDown size={15} className="scope-chevron" aria-hidden="true" />
          </div>
        </div>
      </div>

      <nav className="sidebar-nav">
        {NAV_GROUPS.map((group) => ({
          ...group,
          items: group.items.filter((item) => canOpenPage(item.id, internalRole)),
        }))
          .filter((group) => group.items.length > 0)
          .map((group) => (
          <div key={group.label} className="nav-group">
            <p className="nav-label">{group.label}</p>
            <ul>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = page === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`nav-item${isActive ? " is-active" : ""}${item.planned ? " is-planned" : ""}`}
                      aria-current={isActive ? "page" : undefined}
                      onClick={() => onNavigate(item.id)}
                    >
                      <Icon size={17} aria-hidden="true" />
                      <span className="nav-text">{item.label}</span>
                      {item.planned && <span className="nav-tag">Soon</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="sidebar-account">
        <button
          type="button"
          className={`account-link${page === "account" ? " is-active" : ""}`}
          onClick={() => onNavigate("account")}
          aria-current={page === "account" ? "page" : undefined}
          title="Account settings"
        >
          <span className="avatar" aria-hidden="true">
            {initials(account?.fullName)}
          </span>
          <span className="account-copy">
            <strong>{account?.fullName}</strong>
            <small>{account?.email}</small>
          </span>
        </button>
        <button type="button" className="icon-button" onClick={onSignOut} aria-label="Sign out" title="Sign out">
          <LogOut size={17} />
        </button>
      </div>

      {/* Terms and privacy stay one click away from every screen. */}
      <nav className="sidebar-legal" aria-label="Legal">
        {[
          { id: "terms", label: "Terms of Use", icon: ScrollText },
          { id: "privacy", label: "Privacy Policy", icon: ShieldCheck },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`legal-button${page === id ? " is-active" : ""}`}
            aria-current={page === id ? "page" : undefined}
            onClick={() => onNavigate(id)}
          >
            <Icon size={14} aria-hidden="true" />
            {label}
          </button>
        ))}
      </nav>
    </aside>
  );
}

export default Sidebar;

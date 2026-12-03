import {
  Activity,
  BarChart3,
  ClipboardCheck,
  FileText,
  History,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  SearchCode,
  ServerCog,
  Upload,
  Users,
  ScrollText,
  Hourglass,
} from "lucide-react";

// Sidebar structure, in the order of the work: run scans, review results,
// share with a team, get help. Internal items list the internal roles that
// may open them; the planned group lists screens without a backend.
export const NAV_GROUPS = [
  {
    label: "Scans",
    items: [
      { id: "overview", label: "Overview", icon: LayoutDashboard },
      { id: "new-scan", label: "New scan", icon: Upload },
      { id: "history", label: "Scan history", icon: History },
      { id: "results", label: "Scan results", icon: ListChecks },
      { id: "reports", label: "Reports", icon: FileText },
      { id: "fresh-links", label: "Fresh links", icon: Hourglass },
    ],
  },
  {
    label: "Review",
    items: [{ id: "review", label: "Assigned to me", icon: ClipboardCheck }],
  },
  {
    label: "Team",
    items: [{ id: "workspaces", label: "Workspaces", icon: Users }],
  },
  {
    label: "Help",
    items: [{ id: "support", label: "Support", icon: LifeBuoy }],
  },
  {
    label: "Internal",
    internal: true,
    items: [
      // Mirrors the API: requireSupport on /support/queue routes and
      // requireInternalRole("SUPPORT", "ADMIN", "OPERATOR") on /operations/health,
      // requireInternalRole("ADMIN") on /admin/jobs (UC-04 Inspect Scan Jobs).
      { id: "support-queue", label: "Support queue", icon: Activity, roles: ["SUPPORT"] },
      { id: "admin-jobs", label: "Job inspection", icon: SearchCode, roles: ["ADMIN"] },
      { id: "health", label: "System health", icon: ServerCog, roles: ["SUPPORT", "ADMIN", "OPERATOR"] },
      // requireInternalRole("ADMIN", "OPERATOR") on /logs; security events are ADMIN only.
      { id: "logs", label: "System logs", icon: ScrollText, roles: ["ADMIN", "OPERATOR"] },
    ],
  },
  {
    label: "Planned",
    items: [
      { id: "analytics", label: "Analytics", icon: BarChart3, planned: true },
    ],
  },
];

export const INTERNAL_ROLES = ["SUPPORT", "ADMIN", "OPERATOR"];

const ITEMS = NAV_GROUPS.flatMap((group) => group.items);

// Whether an account with this internal role may open a page. Pages without a
// roles list are open to every signed-in account. The API still enforces access.
export function canOpenPage(pageId, internalRole) {
  const item = ITEMS.find((entry) => entry.id === pageId);
  return !item?.roles || item.roles.includes(internalRole);
}

export const PAGE_LABELS = {
  ...Object.fromEntries(NAV_GROUPS.flatMap((group) => group.items.map((item) => [item.id, item.label]))),
  account: "Account settings",
};

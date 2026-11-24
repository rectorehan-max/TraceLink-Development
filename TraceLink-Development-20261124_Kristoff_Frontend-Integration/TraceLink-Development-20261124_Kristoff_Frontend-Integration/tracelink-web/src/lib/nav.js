import {
  Activity,
  BarChart3,
  ClipboardCheck,
  FileText,
  History,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  ServerCog,
  Upload,
  Users,
} from "lucide-react";

// Sidebar structure, in the order of the work: run scans, review results,
// share with a team, get help. The internal group only appears for accounts
// with the support role; the planned group lists screens without a backend.
export const NAV_GROUPS = [
  {
    label: "Scans",
    items: [
      { id: "overview", label: "Overview", icon: LayoutDashboard },
      { id: "new-scan", label: "New scan", icon: Upload },
      { id: "history", label: "Scan history", icon: History },
      { id: "results", label: "Scan results", icon: ListChecks },
      { id: "reports", label: "Reports", icon: FileText },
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
      { id: "support-queue", label: "Support queue", icon: Activity },
      { id: "health", label: "System health", icon: ServerCog },
    ],
  },
  {
    label: "Planned",
    items: [
      { id: "analytics", label: "Analytics", icon: BarChart3, planned: true },
    ],
  },
];

export const PAGE_LABELS = {
  ...Object.fromEntries(NAV_GROUPS.flatMap((group) => group.items.map((item) => [item.id, item.label]))),
  account: "Account settings",
};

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
  Siren,
  UserCog,
  DatabaseZap,
} from "lucide-react";

// Who sees what, from the actor table in Final Paper 3:
//   SEO Specialist and Workspace Owner (internalRole USER): UC-01, 02, 03, 05, 06
//   Support Staff (SUPPORT):            UC-01, UC-07
//   System Administrator (ADMIN):       UC-01, UC-04, UC-07
//   Platform Operator (OPERATOR):       UC-01, UC-07
// Account settings (UC-01) is open to everyone and isn't in the menu.
// This only shapes the menus; the API still enforces access on every route.
const EXTERNAL = ["USER"];
const EVERYONE = ["USER", "SUPPORT", "ADMIN", "OPERATOR"];

export const NAV_GROUPS = [
  {
    label: "Scans",
    items: [
      { id: "overview", label: "Overview", icon: LayoutDashboard, roles: EXTERNAL },
      { id: "new-scan", label: "New scan", icon: Upload, roles: EXTERNAL },
      { id: "history", label: "Scan history", icon: History, roles: EXTERNAL },
      { id: "results", label: "Scan results", icon: ListChecks, roles: EXTERNAL },
      { id: "reports", label: "Reports", icon: FileText, roles: EXTERNAL },
      { id: "fresh-links", label: "Fresh links", icon: Hourglass, roles: EXTERNAL },
    ],
  },
  {
    label: "Review",
    items: [{ id: "review", label: "Assigned to me", icon: ClipboardCheck, roles: EXTERNAL }],
  },
  {
    label: "Team",
    items: [{ id: "workspaces", label: "Workspaces", icon: Users, roles: EXTERNAL }],
  },
  {
    label: "Internal",
    internal: true,
    items: [
      // Mirrors the API: requireSupport on /support/queue routes,
      // requireInternalRole("ADMIN") on /admin/jobs (UC-04 Inspect Scan Jobs) and
      // requireInternalRole("SUPPORT", "ADMIN", "OPERATOR") on /operations/health.
      { id: "support-queue", label: "Support queue", icon: Activity, roles: ["SUPPORT"] },
      { id: "admin-jobs", label: "Job inspection", icon: SearchCode, roles: ["ADMIN"] },
      { id: "health", label: "System health", icon: ServerCog, roles: ["SUPPORT", "ADMIN", "OPERATOR"] },
      // requireInternalRole("ADMIN", "OPERATOR") on /logs; security events are ADMIN only.
      { id: "logs", label: "System logs", icon: ScrollText, roles: ["ADMIN", "OPERATOR"] },
      // SRS FR-8.2 / FR-8.4 / FR-8.6 (added 20261207). Mirrors requireInternalRole
      // on /support/escalations, /admin/users and /admin/integrity (ADMIN only;
      // ADR 084 removed the Operator escalation inbox).
      { id: "escalations", label: "Escalated tickets", icon: Siren, roles: ["ADMIN"] },
      { id: "admin-users", label: "Users and access", icon: UserCog, roles: ["ADMIN"] },
      { id: "integrity", label: "Data integrity", icon: DatabaseZap, roles: ["ADMIN"] },
    ],
  },
  {
    label: "Insights",
    items: [{ id: "analytics", label: "Analytics", icon: BarChart3, roles: EVERYONE }],
  },
  {
    label: "Help",
    // Raising your own ticket belongs to the external actors. Platform
    // Operators (ADR 084) report incidents to IT Support or straight to System
    // Administrators, and follow them under My tickets. Support staff work
    // every ticket from the Support queue instead.
    items: [
      { id: "support", label: "Support", icon: LifeBuoy, roles: EXTERNAL },
      { id: "report-incident", label: "Report incident", icon: Siren, roles: ["OPERATOR"] },
      { id: "my-tickets", label: "My tickets", icon: LifeBuoy, roles: ["OPERATOR"] },
    ],
  },
];

export const INTERNAL_ROLES = ["SUPPORT", "ADMIN", "OPERATOR"];

const ITEMS = NAV_GROUPS.flatMap((group) => group.items);

// Whether an account with this internal role may open a page. Pages without a
// roles list (account settings) are open to every signed-in account.
export function canOpenPage(pageId, internalRole) {
  const item = ITEMS.find((entry) => entry.id === pageId);
  return !item?.roles || item.roles.includes(internalRole);
}

// Where each actor lands after signing in, or when a page isn't theirs.
const HOME = { USER: "overview", SUPPORT: "support-queue", ADMIN: "admin-jobs", OPERATOR: "health" };

export function homePageFor(internalRole) {
  return HOME[internalRole] ?? "overview";
}

export const PAGE_LABELS = {
  ...Object.fromEntries(NAV_GROUPS.flatMap((group) => group.items.map((item) => [item.id, item.label]))),
  account: "Account settings",
  terms: "Terms of Use",
  privacy: "Privacy Policy",
};

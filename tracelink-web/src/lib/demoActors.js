// Local demo accounts, one per human actor in the TraceLink paper
// ("five direct human user roles", Final Paper 3; scopes from the product
// backlog role table). Created by tracelink-api/scripts/seed-demo-actors.js.
//
// The password comes from tracelink-web/.env.development.local (git-ignored),
// which Vite loads only in development, so production builds never show this.
// D-10 handover: demo sign-in exists only in development builds. In a
// production build import.meta.env.DEV is false, so Vite drops the value.
export const DEMO_PASSWORD = import.meta.env.DEV ? import.meta.env.VITE_DEMO_PASSWORD || "" : "";

export const DEMO_ACTORS = [
  {
    key: "seo",
    actor: "SEO Specialist",
    email: "seo.specialist@demo.tracelink.test",
    kind: "External",
    scope: "Batch preparation, scans, monitoring, result review, manual override and export.",
  },
  {
    key: "owner",
    actor: "Workspace Owner / Team Administrator",
    email: "workspace.owner@demo.tracelink.test",
    kind: "External",
    scope: "Workspaces, membership, roles, shared results, review coordination and report access.",
  },
  {
    key: "admin",
    actor: "System Administrator",
    email: "system.admin@demo.tracelink.test",
    kind: "Internal",
    scope: "Platform user and access administration, logs, security events and data integrity.",
    note: "Uses the ADMIN role: Job inspection (read-only) and System health. Admin retry, account management and logs aren't built in the backend yet.",
  },
  {
    key: "support",
    actor: "Operations / Support Staff",
    email: "support.staff@demo.tracelink.test",
    kind: "Internal",
    scope: "Support cases, authorized diagnostics, service status and escalation.",
  },
  {
    key: "operator",
    actor: "Project Team / Platform Operator",
    email: "platform.operator@demo.tracelink.test",
    kind: "Internal",
    scope: "Queue and worker monitoring, service health, failures, usage and AI/API cost.",
    note: "Uses the OPERATOR role, which opens System health. Worker heartbeat and AI service checks aren't built in the backend yet.",
  },
];

// Creates one local demo account per human actor in the TraceLink paper, for
// the web app's demo sign-in panel. Development databases only.
//
//   cd tracelink-api
//   node scripts/seed-demo-actors.js
//
// Needs the API running on http://127.0.0.1:3000 (accounts are created through
// POST /api/auth/register so the backend hashes passwords as usual) and the
// demo password in tracelink-web/.env.development.local (VITE_DEMO_PASSWORD).
// Safe to run again: existing accounts and the demo workspace are reused.
const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });
require("dotenv").config({ path: path.join(__dirname, "..", "..", "tracelink-web", ".env.development.local"), quiet: true });
const { PrismaClient } = require("@prisma/client");

const API = process.env.DEMO_API_URL || "http://127.0.0.1:3000/api";
const PASSWORD = process.env.VITE_DEMO_PASSWORD;
const WORKSPACE_NAME = "Demo SEO Team";

// Must match tracelink-web/src/lib/demoActors.js.
const ACTORS = [
  { email: "seo.specialist@demo.tracelink.test", fullName: "SEO Specialist (demo)", internalRole: "USER" },
  { email: "workspace.owner@demo.tracelink.test", fullName: "Workspace Owner (demo)", internalRole: "USER" },
  { email: "system.admin@demo.tracelink.test", fullName: "System Administrator (demo)", internalRole: "ADMIN" },
  { email: "support.staff@demo.tracelink.test", fullName: "Support Staff (demo)", internalRole: "SUPPORT" },
  { email: "platform.operator@demo.tracelink.test", fullName: "Platform Operator (demo)", internalRole: "OPERATOR" },
];

async function main() {
  if (!PASSWORD || PASSWORD.length < 12) {
    throw new Error("Set VITE_DEMO_PASSWORD (12+ characters) in tracelink-web/.env.development.local first.");
  }

  const prisma = new PrismaClient();
  try {
    const ids = {};
    for (const actor of ACTORS) {
      const response = await fetch(`${API}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: actor.fullName, email: actor.email, password: PASSWORD }),
      });
      if (response.status !== 201 && response.status !== 409) {
        throw new Error(`Registering ${actor.email} failed with HTTP ${response.status}`);
      }
      const user = await prisma.user.update({
        where: { email: actor.email },
        data: { internalRole: actor.internalRole },
        select: { id: true },
      });
      ids[actor.email] = user.id;
      console.log(`${response.status === 201 ? "created" : "exists "}  ${actor.fullName}  (account ${user.id}, ${actor.internalRole})`);
    }

    const ownerId = ids["workspace.owner@demo.tracelink.test"];
    const memberId = ids["seo.specialist@demo.tracelink.test"];
    let workspace = await prisma.workspace.findFirst({ where: { name: WORKSPACE_NAME, createdById: ownerId } });
    if (!workspace) {
      workspace = await prisma.workspace.create({
        data: { name: WORKSPACE_NAME, createdById: ownerId, members: { create: { userId: ownerId, role: "OWNER" } } },
      });
    }
    await prisma.workspaceMember.upsert({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId: memberId } },
      create: { workspaceId: workspace.id, userId: memberId, role: "MEMBER" },
      update: {},
    });
    console.log(`workspace "${WORKSPACE_NAME}" (id ${workspace.id}): owner ${ownerId}, member ${memberId}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});

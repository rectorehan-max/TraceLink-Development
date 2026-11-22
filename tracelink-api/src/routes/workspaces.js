// Author: Amiel Chavez
// Created date: 20261122
const express = require("express");
const prisma = require("../lib/prisma");
const { requireAccount } = require("../lib/accountSession");

const router = express.Router();
const workspaceFields = { id: true, name: true, createdAt: true };

// <---- Workspace Creation and Listing START ---->
router.post("/workspaces", requireAccount, async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!name || name.length > 150 || name.includes("\0")) {
    return res.status(400).json({ error: "Provide a workspace name of 1 to 150 characters" });
  }

  const userId = res.locals.account.id;
  const workspace = await prisma.workspace.create({
    data: {
      name,
      createdById: userId,
      members: { create: { userId, role: "OWNER" } },
    },
    select: workspaceFields,
  });
  return res.status(201).json({ workspace: { ...workspace, role: "OWNER" } });
});

router.get("/workspaces", requireAccount, async (_req, res) => {
  const memberships = await prisma.workspaceMember.findMany({
    where: { userId: res.locals.account.id },
    orderBy: [{ workspace: { createdAt: "desc" } }, { workspaceId: "desc" }],
    select: { role: true, workspace: { select: workspaceFields } },
  });
  return res.json({
    workspaces: memberships.map(({ workspace, role }) => ({ ...workspace, role })),
  });
});
// <---- Workspace Creation and Listing END ---->

module.exports = router;

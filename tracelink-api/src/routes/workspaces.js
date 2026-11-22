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

// <---- Workspace Membership Management START ---->
// Modified by: Amiel Chavez
// Modified date: 20261122
const managedRoles = ["ADMIN", "MEMBER"];

function parseUserOrWorkspaceId(value) {
  return /^[1-9][0-9]*$/.test(value) && Number(value) <= 2147483647 ? Number(value) : null;
}

async function requireWorkspaceOwner(req, res, next) {
  const workspaceId = parseUserOrWorkspaceId(req.params.workspaceId);
  if (!workspaceId) return res.status(400).json({ error: "Invalid workspace ID" });

  const membership = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId: res.locals.account.id } },
    select: { role: true },
  });
  if (!membership) return res.status(404).json({ error: "Workspace not found" });
  if (membership.role !== "OWNER") {
    return res.status(403).json({ error: "Only the workspace owner can manage membership" });
  }
  res.locals.workspaceId = workspaceId;
  return next();
}

router.post("/workspaces/:workspaceId/members", requireAccount, requireWorkspaceOwner, async (req, res) => {
  const { userId, role = "MEMBER" } = req.body ?? {};
  if (!Number.isInteger(userId) || userId < 1 || userId > 2147483647 || !managedRoles.includes(role)) {
    return res.status(400).json({ error: "Provide an account ID and a role of ADMIN or MEMBER" });
  }

  const user = await prisma.user.findFirst({
    where: { id: userId, accountStatus: "ACTIVE" },
    select: { id: true },
  });
  if (!user) return res.status(404).json({ error: "Active account not found" });

  try {
    const member = await prisma.workspaceMember.create({
      data: { workspaceId: res.locals.workspaceId, userId, role },
    });
    return res.status(201).json({ member });
  } catch (error) {
    if (error.code !== "P2002") throw error;
    return res.status(409).json({ error: "Account is already a workspace member" });
  }
});

async function requireManageableMember(req, res, next) {
  const userId = parseUserOrWorkspaceId(req.params.userId);
  if (!userId) return res.status(400).json({ error: "Invalid account ID" });
  if (userId === res.locals.account.id) {
    return res.status(409).json({ error: "Workspace owner membership cannot be changed" });
  }
  res.locals.memberFilter = { workspaceId: res.locals.workspaceId, userId, role: { not: "OWNER" } };
  return next();
}

router.patch("/workspaces/:workspaceId/members/:userId", requireAccount, requireWorkspaceOwner, requireManageableMember, async (req, res) => {
  const { role } = req.body ?? {};
  if (!managedRoles.includes(role)) return res.status(400).json({ error: "Use a role of ADMIN or MEMBER" });

  const where = res.locals.memberFilter;
  const { count } = await prisma.workspaceMember.updateMany({ where, data: { role } });
  if (!count) return res.status(404).json({ error: "Manageable member not found" });
  return res.json({ member: { workspaceId: where.workspaceId, userId: where.userId, role } });
});

router.delete("/workspaces/:workspaceId/members/:userId", requireAccount, requireWorkspaceOwner, requireManageableMember, async (_req, res) => {
  const { count } = await prisma.workspaceMember.deleteMany({ where: res.locals.memberFilter });
  if (!count) return res.status(404).json({ error: "Manageable member not found" });
  return res.sendStatus(204);
});
// <---- Workspace Membership Management END ---->


// <---- Workspace Review Assignments START ---->
// Modified by: Amiel Chavez
// Modified date: 20261122
async function requireAssignableResult(req, res, next) {
  const workspaceId = parseUserOrWorkspaceId(req.params.workspaceId);
  const resultId = parseUserOrWorkspaceId(req.params.resultId);
  if (!workspaceId || !resultId) return res.status(400).json({ error: "Invalid workspace or result ID" });

  const member = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId: res.locals.account.id } },
    select: { role: true },
  });
  if (!member) return res.status(404).json({ error: "Workspace not found" });
  if (!["OWNER", "ADMIN"].includes(member.role)) {
    return res.status(403).json({ error: "Only workspace owners and admins can manage review assignments" });
  }

  const result = await prisma.scanResult.findFirst({
    where: { id: resultId, job: { batch: { workspaceId } } },
    select: { checkedAt: true },
  });
  if (!result) return res.status(404).json({ error: "Scan result not found" });
  if (!result.checkedAt) return res.status(409).json({ error: "Scan result is still processing" });
  res.locals.assignmentTarget = { workspaceId, scanResultId: resultId };
  return next();
}

const assignmentPath = "/workspaces/:workspaceId/results/:resultId/assignment";

router.put(assignmentPath, requireAccount, requireAssignableResult, async (req, res) => {
  const { assigneeId } = req.body ?? {};
  if (!Number.isInteger(assigneeId) || assigneeId < 1 || assigneeId > 2147483647) {
    return res.status(400).json({ error: "Provide a valid assignee account ID" });
  }

  const { workspaceId, scanResultId } = res.locals.assignmentTarget;
  const assignee = await prisma.workspaceMember.findFirst({
    where: { workspaceId, userId: assigneeId, user: { accountStatus: "ACTIVE" } },
    select: { userId: true },
  });
  if (!assignee) return res.status(404).json({ error: "Active workspace member not found" });

  const details = { assigneeId, assignedById: res.locals.account.id, assignedAt: new Date() };
  const assignment = await prisma.reviewAssignment.upsert({
    where: { scanResultId },
    create: { scanResultId, ...details },
    update: details,
  });
  return res.json({ assignment });
});

router.delete(assignmentPath, requireAccount, requireAssignableResult, async (_req, res) => {
  const { count } = await prisma.reviewAssignment.deleteMany({
    where: { scanResultId: res.locals.assignmentTarget.scanResultId },
  });
  if (!count) return res.status(404).json({ error: "Review assignment not found" });
  return res.sendStatus(204);
});

router.get("/review-assignments", requireAccount, async (_req, res) => {
  const assigneeId = res.locals.account.id;
  const assignments = await prisma.reviewAssignment.findMany({
    where: {
      assigneeId,
      scanResult: { job: { batch: { workspace: { members: { some: { userId: assigneeId } } } } } },
    },
    orderBy: [{ assignedAt: "desc" }, { id: "desc" }],
    include: {
      scanResult: { select: { scanJobId: true, job: { select: { batch: { select: { workspaceId: true } } } } } },
    },
  });
  return res.json({
    assignments: assignments.map(({ scanResult, ...assignment }) => ({
      ...assignment,
      scanJobId: scanResult.scanJobId,
      workspaceId: scanResult.job.batch.workspaceId,
    })),
  });
});
// <---- Workspace Review Assignments END ---->


module.exports = router;

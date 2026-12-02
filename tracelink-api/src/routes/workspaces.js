// Author: Amiel Chavez
// Created date: 20261122
// Modified by: Rehan Recto
// Date: 20261202
const { randomBytes } = require("node:crypto");
const express = require("express");
const prisma = require("../lib/prisma");
const { hashToken, requireAccount } = require("../lib/accountSession");
const { firstInWindow, logSecurity, routeOf } = require("../lib/logger");

const router = express.Router();
const workspaceFields = { id: true, name: true, createdAt: true };

// Records a refused workspace action in the security log.
function logDenied(req, res, workspaceId, reason) {
  logSecurity(req, res, {
    event_type: "ACCESS_DENIED",
    severity: "WARNING",
    action: "WORKSPACE_ACCESS",
    status: "DENIED",
    reason,
    workspace_id: workspaceId,
    metadata: { method: req.method, path: routeOf(req) },
  });
}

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
    logDenied(req, res, workspaceId, "NOT_WORKSPACE_OWNER");
    return res.status(403).json({ error: "Only the workspace owner can manage membership" });
  }
  res.locals.workspaceId = workspaceId;
  return next();
}

// <---- Workspace Member Directory START ---->
// Modified by: Amiel Chavez
// Modified date: 20261126
router.get("/workspaces/:workspaceId/members", requireAccount, async (req, res) => {
  const workspaceId = parseUserOrWorkspaceId(req.params.workspaceId);
  if (!workspaceId) return res.status(400).json({ error: "Invalid workspace ID" });

  const userId = res.locals.account.id;
  const workspace = await prisma.workspace.findFirst({
    where: { id: workspaceId, members: { some: { userId, role: { in: ["OWNER", "ADMIN"] } } } },
    select: {
      members: {
        orderBy: [{ user: { fullName: "asc" } }, { userId: "asc" }],
        select: { userId: true, role: true, user: { select: { fullName: true } } },
      },
    },
  });

  if (!workspace) {
    const membership = await prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
      select: { userId: true },
    });
    if (!membership) return res.status(404).json({ error: "Workspace not found" });
    logDenied(req, res, workspaceId, "NOT_OWNER_OR_ADMIN");
    return res.status(403).json({ error: "Only workspace owners and admins can view the member directory" });
  }

  const members = workspace.members.map(({ userId, role, user }) => ({ userId, fullName: user.fullName, role }));
  return res.json({ members });
});
// <---- Workspace Member Directory END ---->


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
    logSecurity(req, res, { event_type: "MEMBER_ADDED", action: "ADD_MEMBER", metadata: { member_user_id: userId, role } });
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
  logSecurity(req, res, { event_type: "MEMBER_ROLE_CHANGED", action: "CHANGE_MEMBER_ROLE", metadata: { member_user_id: where.userId, new_role: role } });
  return res.json({ member: { workspaceId: where.workspaceId, userId: where.userId, role } });
});

router.delete("/workspaces/:workspaceId/members/:userId", requireAccount, requireWorkspaceOwner, requireManageableMember, async (req, res) => {
  const { count } = await prisma.workspaceMember.deleteMany({ where: res.locals.memberFilter });
  if (!count) return res.status(404).json({ error: "Manageable member not found" });
  logSecurity(req, res, { event_type: "MEMBER_REMOVED", action: "REMOVE_MEMBER", metadata: { member_user_id: res.locals.memberFilter.userId } });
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
    logDenied(req, res, workspaceId, "NOT_OWNER_OR_ADMIN");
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


// <---- Workspace Invitations START ---->
// Modified by: Amiel Chavez
// Modified date: 20261122
const inviteLifetimeMs = 24 * 60 * 60 * 1000;

router.post("/workspaces/:workspaceId/invitations", requireAccount, requireWorkspaceOwner, async (req, res) => {
  const { inviteeId } = req.body ?? {};
  if (!Number.isInteger(inviteeId) || inviteeId < 1 || inviteeId > 2147483647) {
    return res.status(400).json({ error: "Provide a valid invitee account ID" });
  }

  const workspaceId = res.locals.workspaceId;
  const invitee = await prisma.user.findFirst({
    where: { id: inviteeId, accountStatus: "ACTIVE" },
    select: { workspaceMemberships: { where: { workspaceId }, select: { workspaceId: true } } },
  });
  if (!invitee) return res.status(404).json({ error: "Active account not found" });
  if (invitee.workspaceMemberships.length) {
    return res.status(409).json({ error: "Account is already a workspace member" });
  }

  const token = randomBytes(32).toString("base64url");
  const invitation = await prisma.workspaceInvite.create({
    data: { workspaceId, inviteeId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + inviteLifetimeMs) },
    select: { id: true, workspaceId: true, inviteeId: true, expiresAt: true },
  });
  logSecurity(req, res, { event_type: "INVITATION_CREATED", action: "CREATE_INVITATION", metadata: { invitation_id: invitation.id, invitee_user_id: inviteeId } });
  return res.status(201).json({ invitation, token });
});

router.delete("/workspaces/:workspaceId/invitations/:inviteId", requireAccount, requireWorkspaceOwner, async (req, res) => {
  const id = parseUserOrWorkspaceId(req.params.inviteId);
  if (!id) return res.status(400).json({ error: "Invalid invitation ID" });

  const { count } = await prisma.workspaceInvite.updateMany({
    where: { id, workspaceId: res.locals.workspaceId, acceptedAt: null, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (!count) return res.status(404).json({ error: "Pending invitation not found" });
  logSecurity(req, res, { event_type: "INVITATION_REVOKED", action: "REVOKE_INVITATION", metadata: { invitation_id: id } });
  return res.sendStatus(204);
});

router.post("/workspace-invitations/accept", requireAccount, async (req, res) => {
  const token = req.body?.token;
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return res.status(400).json({ error: "Provide a valid invitation token" });
  }

  const inviteeId = res.locals.account.id;
  const tokenHash = hashToken(token);
  let member;
  try {
    member = await prisma.$transaction(async (tx) => {
      const now = new Date();
      const { count } = await tx.workspaceInvite.updateMany({
        where: { tokenHash, inviteeId, revokedAt: null, acceptedAt: null, expiresAt: { gt: now } },
        data: { acceptedAt: now },
      });
      if (!count) return null;

      const invite = await tx.workspaceInvite.findUniqueOrThrow({
        where: { tokenHash },
        select: { workspaceId: true },
      });
      return tx.workspaceMember.create({
        data: { workspaceId: invite.workspaceId, userId: inviteeId, role: "MEMBER" },
      });
    });
  } catch (error) {
    if (error.code !== "P2002") throw error;
    return res.status(409).json({ error: "Account is already a workspace member" });
  }
  if (!member) {
    if (firstInWindow(`invite:${inviteeId}`)) {
      logSecurity(req, res, {
        event_type: "INVITATION_REJECTED",
        severity: "WARNING",
        action: "ACCEPT_INVITATION",
        status: "FAILURE",
        reason: "INVALID_OR_EXPIRED_INVITATION",
      });
    }
    return res.status(404).json({ error: "Active invitation not found" });
  }
  logSecurity(req, res, {
    event_type: "INVITATION_ACCEPTED",
    action: "ACCEPT_INVITATION",
    workspace_id: member.workspaceId,
    metadata: { role: member.role },
  });
  return res.status(201).json({ member });
});
// <---- Workspace Invitations END ---->


module.exports = router;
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
const workspaceFields = {
  id: true, name: true, createdAt: true,
  // SRS FR-2.1, FR-2.4, FR-2.6 (added 20261207)
  description: true, teamName: true, status: true, archivedAt: true, updatedAt: true,
};

// Optional text field: undefined when absent, null when cleared, false when invalid.
function optionalText(value, max) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") return false;
  const text = value.trim();
  if (text.includes("\0") || text.length > max) return false;
  return text || null;
}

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
  const description = optionalText(req.body?.description, 1000);
  const teamName = optionalText(req.body?.teamName, 150);
  if (description === false || teamName === false) {
    return res.status(400).json({ error: "Keep the description within 1000 characters and the team name within 150" });
  }

  const userId = res.locals.account.id;
  const workspace = await prisma.workspace.create({
    data: {
      name,
      description: description ?? null,
      teamName: teamName ?? null,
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
    select: { role: true, workspace: { select: { name: true, status: true } } },
  });
  if (!membership) return res.status(404).json({ error: "Workspace not found" });
  if (membership.role !== "OWNER") {
    logDenied(req, res, workspaceId, "NOT_WORKSPACE_OWNER");
    return res.status(403).json({ error: "Only the workspace owner can manage membership" });
  }
  res.locals.workspaceId = workspaceId;
  res.locals.workspace = membership.workspace;
  return next();
}

// An archived workspace is read-only (SRS FR-2.6): membership, invitations and
// review assignments can't change until the owner restores it.
function requireActiveWorkspace(_req, res, next) {
  if (res.locals.workspace?.status === "ARCHIVED") {
    return res.status(409).json({ error: "This workspace is archived and read-only. Restore it first." });
  }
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


router.post("/workspaces/:workspaceId/members", requireAccount, requireWorkspaceOwner, requireActiveWorkspace, async (req, res) => {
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

router.patch("/workspaces/:workspaceId/members/:userId", requireAccount, requireWorkspaceOwner, requireActiveWorkspace, requireManageableMember, async (req, res) => {
  const { role } = req.body ?? {};
  if (!managedRoles.includes(role)) return res.status(400).json({ error: "Use a role of ADMIN or MEMBER" });

  const where = res.locals.memberFilter;
  const { count } = await prisma.workspaceMember.updateMany({ where, data: { role } });
  if (!count) return res.status(404).json({ error: "Manageable member not found" });
  logSecurity(req, res, { event_type: "MEMBER_ROLE_CHANGED", action: "CHANGE_MEMBER_ROLE", metadata: { member_user_id: where.userId, new_role: role } });
  return res.json({ member: { workspaceId: where.workspaceId, userId: where.userId, role } });
});

router.delete("/workspaces/:workspaceId/members/:userId", requireAccount, requireWorkspaceOwner, requireActiveWorkspace, requireManageableMember, async (req, res) => {
  const { count } = await prisma.workspaceMember.deleteMany({ where: res.locals.memberFilter });
  if (!count) return res.status(404).json({ error: "Manageable member not found" });
  logSecurity(req, res, { event_type: "MEMBER_REMOVED", action: "REMOVE_MEMBER", metadata: { member_user_id: res.locals.memberFilter.userId } });
  return res.sendStatus(204);
});
// <---- Workspace Membership Management END ---->


// <---- Workspace Settings, Archive, Delete and Transfer START ---->
// Created date: 20261207
// SRS FR-2.3 (transfer ownership), FR-2.4 (edit details), FR-2.6 (archive and
// delete). Owner only. Invalid input keeps the previous settings.
const { sendMail, webLink } = require("../lib/mailer");

router.patch("/workspaces/:workspaceId", requireAccount, requireWorkspaceOwner, requireActiveWorkspace, async (req, res) => {
  const body = req.body ?? {};
  const data = {};
  if (body.name !== undefined) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 150 || name.includes("\0")) {
      return res.status(400).json({ error: "Provide a workspace name of 1 to 150 characters" });
    }
    data.name = name;
  }
  const description = optionalText(body.description, 1000);
  const teamName = optionalText(body.teamName, 150);
  if (description === false || teamName === false) {
    return res.status(400).json({ error: "Keep the description within 1000 characters and the team name within 150" });
  }
  if (description !== undefined) data.description = description;
  if (teamName !== undefined) data.teamName = teamName;
  if (!Object.keys(data).length) return res.status(400).json({ error: "Nothing to change" });

  const workspace = await prisma.workspace.update({
    where: { id: res.locals.workspaceId },
    data,
    select: workspaceFields,
  });
  logSecurity(req, res, { event_type: "WORKSPACE_UPDATED", action: "UPDATE_WORKSPACE", metadata: { fields: Object.keys(data) } });
  return res.json({ workspace: { ...workspace, role: "OWNER" } });
});

async function setWorkspaceStatus(req, res, status) {
  const archived = status === "ARCHIVED";
  if ((res.locals.workspace.status === "ARCHIVED") === archived) {
    return res.status(409).json({ error: archived ? "This workspace is already archived" : "This workspace is already active" });
  }
  const workspace = await prisma.workspace.update({
    where: { id: res.locals.workspaceId },
    data: { status, archivedAt: archived ? new Date() : null },
    select: workspaceFields,
  });
  if (archived) {
    // Pending invitations stop working while the workspace is archived.
    await prisma.workspaceInvite.updateMany({
      where: { workspaceId: res.locals.workspaceId, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  logSecurity(req, res, {
    event_type: archived ? "WORKSPACE_ARCHIVED" : "WORKSPACE_RESTORED",
    action: archived ? "ARCHIVE_WORKSPACE" : "RESTORE_WORKSPACE",
  });
  return res.json({ workspace: { ...workspace, role: "OWNER" } });
}

router.post("/workspaces/:workspaceId/archive", requireAccount, requireWorkspaceOwner, (req, res) =>
  setWorkspaceStatus(req, res, "ARCHIVED"));

router.post("/workspaces/:workspaceId/restore", requireAccount, requireWorkspaceOwner, (req, res) =>
  setWorkspaceStatus(req, res, "ACTIVE"));

// Deletion removes the workspace and the scans saved to it, so it is refused
// while other people still belong to it, and the owner must type its name.
router.delete("/workspaces/:workspaceId", requireAccount, requireWorkspaceOwner, async (req, res) => {
  const workspaceId = res.locals.workspaceId;
  if (typeof req.body?.confirmName !== "string" || req.body.confirmName.trim() !== res.locals.workspace.name) {
    return res.status(400).json({ error: "Type the workspace name exactly to confirm" });
  }
  const others = await prisma.workspaceMember.count({ where: { workspaceId, role: { not: "OWNER" } } });
  if (others) {
    logSecurity(req, res, {
      event_type: "WORKSPACE_DELETE_BLOCKED",
      severity: "WARNING",
      action: "DELETE_WORKSPACE",
      status: "DENIED",
      reason: "WORKSPACE_HAS_MEMBERS",
      metadata: { member_count: others },
    });
    return res.status(409).json({ error: `Remove the ${others} other member${others === 1 ? "" : "s"} first, or transfer ownership instead` });
  }

  const removed = await prisma.$transaction(async (tx) => {
    const batches = await tx.urlBatch.deleteMany({ where: { workspaceId } });
    await tx.workspace.delete({ where: { id: workspaceId } });
    return batches.count;
  });
  logSecurity(req, res, { event_type: "WORKSPACE_DELETED", action: "DELETE_WORKSPACE", metadata: { batches_removed: removed } });
  return res.sendStatus(204);
});

router.post("/workspaces/:workspaceId/transfer", requireAccount, requireWorkspaceOwner, requireActiveWorkspace, async (req, res) => {
  const { userId: newOwnerId } = req.body ?? {};
  const ownerId = res.locals.account.id;
  const workspaceId = res.locals.workspaceId;
  if (!Number.isInteger(newOwnerId) || newOwnerId < 1 || newOwnerId > 2147483647) {
    return res.status(400).json({ error: "Choose the member who becomes the new owner" });
  }
  if (newOwnerId === ownerId) return res.status(409).json({ error: "You already own this workspace" });

  const moved = await prisma.$transaction(async (tx) => {
    const target = await tx.workspaceMember.findFirst({
      where: { workspaceId, userId: newOwnerId, user: { accountStatus: "ACTIVE" } },
      select: { userId: true },
    });
    if (!target) return false;
    await tx.workspaceMember.update({ where: { workspaceId_userId: { workspaceId, userId: newOwnerId } }, data: { role: "OWNER" } });
    // SRS FR-2.3: the former owner becomes a member.
    await tx.workspaceMember.update({ where: { workspaceId_userId: { workspaceId, userId: ownerId } }, data: { role: "MEMBER" } });
    return true;
  });
  if (!moved) return res.status(404).json({ error: "Active workspace member not found" });

  logSecurity(req, res, {
    event_type: "WORKSPACE_OWNERSHIP_TRANSFERRED",
    action: "TRANSFER_OWNERSHIP",
    metadata: { new_owner_user_id: newOwnerId, former_owner_role: "MEMBER" },
  });

  // Notify both people (SRS FR-2.3). A failed email doesn't undo the transfer.
  const people = await prisma.user.findMany({ where: { id: { in: [ownerId, newOwnerId] } }, select: { id: true, email: true, fullName: true } });
  const former = people.find((person) => person.id === ownerId);
  const next = people.find((person) => person.id === newOwnerId);
  const name = res.locals.workspace.name;
  await Promise.all([
    sendMail({
      to: next.email,
      kind: "WORKSPACE_OWNERSHIP_RECEIVED",
      subject: `You now own the workspace "${name}"`,
      text: `Hello ${next.fullName},\n\n${former.fullName} made you the owner of "${name}" on TraceLink. You can now manage its members and settings.`,
    }),
    sendMail({
      to: former.email,
      kind: "WORKSPACE_OWNERSHIP_GIVEN",
      subject: `You transferred the workspace "${name}"`,
      text: `Hello ${former.fullName},\n\n${next.fullName} now owns "${name}". You remain in the workspace as a member.`,
    }),
  ]);
  return res.json({ workspaceId, ownerId: newOwnerId, formerOwnerRole: "MEMBER" });
});
// <---- Workspace Settings, Archive, Delete and Transfer END ---->


// <---- Workspace Review Assignments START ---->
// Modified by: Amiel Chavez
// Modified date: 20261122
async function requireAssignableResult(req, res, next) {
  const workspaceId = parseUserOrWorkspaceId(req.params.workspaceId);
  const resultId = parseUserOrWorkspaceId(req.params.resultId);
  if (!workspaceId || !resultId) return res.status(400).json({ error: "Invalid workspace or result ID" });

  const member = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId: res.locals.account.id } },
    select: { role: true, workspace: { select: { status: true } } },
  });
  if (!member) return res.status(404).json({ error: "Workspace not found" });
  if (!["OWNER", "ADMIN"].includes(member.role)) {
    logDenied(req, res, workspaceId, "NOT_OWNER_OR_ADMIN");
    return res.status(403).json({ error: "Only workspace owners and admins can manage review assignments" });
  }
  if (member.workspace.status === "ARCHIVED") {
    return res.status(409).json({ error: "This workspace is archived and read-only. Restore it first." });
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

router.post("/workspaces/:workspaceId/invitations", requireAccount, requireWorkspaceOwner, requireActiveWorkspace, async (req, res) => {
  // SRS FR-2.2 (updated 20261207): invite by email, or by account ID as before.
  const { inviteeId, email } = req.body ?? {};
  const byEmail = typeof email === "string" && email.trim() !== "";
  const normalizedEmail = byEmail ? email.trim().toLowerCase() : "";
  if (byEmail ? normalizedEmail.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    : !Number.isInteger(inviteeId) || inviteeId < 1 || inviteeId > 2147483647) {
    return res.status(400).json({ error: "Enter the email address (or account ID) of the person you're inviting" });
  }

  const workspaceId = res.locals.workspaceId;
  const invitee = await prisma.user.findFirst({
    where: { ...(byEmail ? { email: normalizedEmail } : { id: inviteeId }), accountStatus: "ACTIVE" },
    select: { id: true, email: true, fullName: true, workspaceMemberships: { where: { workspaceId }, select: { workspaceId: true } } },
  });
  if (!invitee) {
    return res.status(404).json({
      error: byEmail ? "No active TraceLink account uses this email. Ask them to sign up first." : "Active account not found",
    });
  }
  if (invitee.workspaceMemberships.length) {
    return res.status(409).json({ error: "Account is already a workspace member" });
  }
  // SRS FR-2.2: reject duplicate invitations while one is still pending.
  const pending = await prisma.workspaceInvite.findFirst({
    where: { workspaceId, inviteeId: invitee.id, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
    select: { id: true },
  });
  if (pending) return res.status(409).json({ error: "This person already has a pending invitation. Revoke it first to send a new one." });

  const token = randomBytes(32).toString("base64url");
  const invitation = await prisma.workspaceInvite.create({
    data: { workspaceId, inviteeId: invitee.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + inviteLifetimeMs) },
    select: { id: true, workspaceId: true, inviteeId: true, expiresAt: true },
  });
  logSecurity(req, res, { event_type: "INVITATION_CREATED", action: "CREATE_INVITATION", metadata: { invitation_id: invitation.id, invitee_user_id: invitee.id, by_email: byEmail } });

  const emailed = await sendMail({
    to: invitee.email,
    kind: "WORKSPACE_INVITATION",
    subject: `You're invited to the workspace "${res.locals.workspace.name}"`,
    text: `Hello ${invitee.fullName},\n\n${res.locals.account.fullName} invited you to the TraceLink workspace "${res.locals.workspace.name}". Sign in and open this link within 24 hours to join:\n${webLink(`/workspaces?invite=${token}`)}\n\nOr paste this code under Workspaces > Join with a code:\n${token}`,
  });
  return res.status(201).json({ invitation, token, emailed });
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
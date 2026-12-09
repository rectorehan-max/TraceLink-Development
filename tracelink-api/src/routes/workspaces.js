// Author: Amiel Chavez
// Created date: 20261122
// Modified by: Rehan Recto
// Date: 20261202
const { randomBytes } = require("node:crypto");
const express = require("express");
const prisma = require("../lib/prisma");
const { hashToken, requireAccount } = require("../lib/accountSession");
const { firstInWindow, logEvent, logSecurity, routeOf } = require("../lib/logger");

const { lifecycleTransaction, currentActor, confirmWithPassword, rejectTransition } = require("../lib/accountLifecycle");
const { requireSeoUser, scanWrite, workspaceAccess, workspaceMembership, deny, notFound, memberPermissionSelect, workspaceActionSelect, workspaceRoleDenied } = require("../lib/scanAuthorization");

const { cancelAssignments } = require("../lib/reviewAssignment");

const router = express.Router();

function describeWorkspace(workspace, role, internalRole = "USER") {
  const { status, ...rest } = workspace;
  const memberPermissions = Object.fromEntries(Object.keys(memberPermissionSelect).map((key) => [key, rest[key]]));
  for (const key of Object.keys(memberPermissionSelect)) delete rest[key];
  const canRead = internalRole === "USER";
  const canWrite = canRead && status === "ACTIVE";
  const canManage = canWrite && role === "OWNER";
  const canReview = canWrite && !workspaceRoleDenied(workspace, role, "review");
  return { ...rest, status, role, memberPermissions, capabilities: {
    submitScans: canWrite && !workspaceRoleDenied(workspace, role, "submit"),
    refreshScans: canWrite && !workspaceRoleDenied(workspace, role, "refresh"),
    review: canReview,
    receiveReviewAssignments: canReview,
    manageReviewAssignments: canWrite && (role === "OWNER" || role === "ADMIN"),
    viewMemberDirectory: role === "OWNER" || role === "ADMIN",
    export: canRead && !workspaceRoleDenied(workspace, role, "export"),
    manageInvitations: canManage,
    manageMembers: canManage,
    editSettings: canManage,
    editPermissions: canManage,
    transferOwnership: canManage,
    archive: canManage,
    restore: canRead && status === "ARCHIVED" && role === "OWNER",
    delete: canRead && role === "OWNER",
  } };
}
const workspaceFields = {
  id: true, name: true, createdAt: true,
  // SRS FR-2.1, FR-2.4, FR-2.6 (added 20261207)
  description: true, teamName: true, status: true, archivedAt: true, updatedAt: true, ...memberPermissionSelect,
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
router.post("/workspaces", requireAccount, requireSeoUser, async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!name || name.length > 150 || name.includes("\0")) {
    return res.status(400).json({ error: "Provide a workspace name of 1 to 150 characters" });
  }
  const description = optionalText(req.body?.description, 1000);
  const teamName = optionalText(req.body?.teamName, 150);
  if (description === false || teamName === false) {
    return res.status(400).json({ error: "Keep the description within 1000 characters and the team name within 150" });
  }

  const workspace = await scanWrite(req, res, async (tx, userId) => {
    return tx.workspace.create({
      data: {
        name,
        description: description ?? null,
        teamName: teamName ?? null,
        createdById: userId,
        members: { create: { userId, role: "OWNER" } },
      },
      select: workspaceFields,
    });
  });
  if (workspace.error) return deny(res, workspace);
  return res.status(201).json({ workspace: describeWorkspace(workspace, "OWNER", res.locals.account.internalRole) });
});

router.get("/workspaces", requireAccount, async (_req, res) => {
  const memberships = await prisma.workspaceMember.findMany({
    where: { userId: res.locals.account.id },
    orderBy: [{ workspace: { createdAt: "desc" } }, { workspaceId: "desc" }],
    select: { role: true, workspace: { select: workspaceFields } },
  });
  return res.json({
    workspaces: memberships.map(({ workspace, role }) => describeWorkspace(workspace, role, res.locals.account.internalRole)),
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
    return res.status(403).json({ code: "WORKSPACE_OWNER_REQUIRED", error: "Only the workspace owner can manage this workspace setting" });
  }
  res.locals.workspaceId = workspaceId;
  res.locals.workspace = membership.workspace;
  return next();
}

// An archived workspace is read-only (SRS FR-2.6): membership, invitations and
// review assignments can't change until the owner restores it.
function requireActiveWorkspace(_req, res, next) {
  if (res.locals.workspace?.status === "ARCHIVED") {
    return res.status(409).json({ code: "WORKSPACE_ARCHIVED", error: "This workspace is archived and read-only. Restore it first." });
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
    return res.status(403).json({ code: "WORKSPACE_DIRECTORY_ROLE_REQUIRED", error: "Only workspace owners and admins can view the member directory" });
  }

  const members = workspace.members.map(({ userId, role, user }) => ({ userId, fullName: user.fullName, role }));
  return res.json({ members });
});
// <---- Workspace Member Directory END ---->


router.post("/workspaces/:workspaceId/members", requireAccount, requireSeoUser, requireWorkspaceOwner, (_req, res) =>
  res.status(410).json({
    code: "WORKSPACE_INVITATION_REQUIRED",
    error: "Send an email invitation. The recipient must accept it to join.",
  }));

async function requireManageableMember(req, res, next) {
  const userId = parseUserOrWorkspaceId(req.params.userId);
  if (!userId) return res.status(400).json({ error: "Invalid account ID" });
  if (userId === res.locals.account.id) {
    return res.status(409).json({ error: "Workspace owner membership cannot be changed" });
  }
  res.locals.memberFilter = { workspaceId: res.locals.workspaceId, userId, role: { not: "OWNER" } };
  return next();
}

router.patch("/workspaces/:workspaceId/members/:userId", requireAccount, requireSeoUser, requireWorkspaceOwner, requireActiveWorkspace, requireManageableMember, async (req, res) => {
  const { role } = req.body ?? {};
  if (!managedRoles.includes(role)) return res.status(400).json({ error: "Use a role of ADMIN or MEMBER" });

  const where = res.locals.memberFilter;
  const result = await changeMembership(req, res, async (tx, where) => {
    const member = await tx.workspaceMember.findFirst({ where, select: { role: true } });
    if (!member) return { count: 0 };
    if (member.role !== role) await tx.workspaceMember.updateMany({ where, data: { role } });
    return { count: 1, previousRole: member.role };
  });
  if (result.error) return deny(res, result);
  if (result.previousRole !== role) {
    logSecurity(req, res, {
      event_type: "MEMBER_ROLE_CHANGED", action: "CHANGE_MEMBER_ROLE",
      metadata: { workspace_id: where.workspaceId, member_user_id: where.userId, previous_role: result.previousRole, new_role: role },
    });
  }
  return res.json({ member: { workspaceId: where.workspaceId, userId: where.userId, role } });
});

router.delete("/workspaces/:workspaceId/members/:userId", requireAccount, requireSeoUser, requireWorkspaceOwner, requireActiveWorkspace, requireManageableMember, async (req, res) => {
  const result = await changeMembership(req, res, async (tx, where) => {
    const removed = await tx.workspaceMember.deleteMany({ where });
    if (removed.count) {
      await cancelAssignments(tx, {
        assigneeId: where.userId,
        scanResult: { job: { batch: { workspaceId: where.workspaceId } } },
      }, "MEMBER_REMOVED", res.locals.account.id);
    }
    return removed;
  });
  if (result.error) return deny(res, result);
  logSecurity(req, res, { event_type: "MEMBER_REMOVED", action: "REMOVE_MEMBER", metadata: { member_user_id: res.locals.memberFilter.userId } });
  return res.sendStatus(204);
});

function changeMembership(req, res, operation) {
  return lifecycleTransaction(async (tx) => {
    const actor = await currentActor(tx, req, res);
    if (!actor) return { status: 401, error: "Sign-in required" };
    if (actor.internalRole !== "USER") return { status: 403, error: "SEO user access required" };
    const where = res.locals.memberFilter;
    const owner = await tx.workspaceMember.findFirst({
      where: { workspaceId: where.workspaceId, userId: actor.id, role: "OWNER", workspace: { status: "ACTIVE" } },
      select: { userId: true },
    });
    if (!owner) return workspaceChanged;
    const changed = await operation(tx, where);
    return changed.count ? changed : notFound("Manageable member");
  });
}
// <---- Workspace Membership Management END ---->


// <---- Workspace Settings, Archive, Delete and Transfer START ---->
// Created date: 20261207
// SRS FR-2.3 (transfer ownership), FR-2.4 (edit details), FR-2.6 (archive and
// delete). Owner only. Invalid input keeps the previous settings.
const { sendMail, webLink } = require("../lib/mailer");

router.patch("/workspaces/:workspaceId", requireAccount, requireSeoUser, requireWorkspaceOwner, requireActiveWorkspace, async (req, res) => {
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

  const workspace = await scanWrite(req, res, async (tx, userId) => {
    const where = activeOwner(res.locals.workspaceId, userId);
    const changed = await tx.workspace.updateMany({ where, data });
    if (!changed.count) return workspaceChanged;
    return tx.workspace.findUnique({ where: { id: where.id }, select: workspaceFields });
  });
  if (workspace.error) return deny(res, workspace);
  logSecurity(req, res, { event_type: "WORKSPACE_UPDATED", action: "UPDATE_WORKSPACE", metadata: { fields: Object.keys(data) } });
  return res.json({ workspace: describeWorkspace(workspace, "OWNER", res.locals.account.internalRole) });
});

const workspaceChanged = {
  status: 409, code: "WORKSPACE_STATE_CHANGED", error: "The workspace state or ownership has changed",
};

function activeOwner(id, userId) {
  return { id, status: "ACTIVE", members: { some: { userId, role: "OWNER" } } };
}

async function setWorkspaceStatus(req, res, status) {
  const archived = status === "ARCHIVED";
  const workspaceId = res.locals.workspaceId;
  let expectedArchivedAt;
  let passwordHash;
  if (!archived) {
    const timestamp = req.body?.expectedArchivedAt;
    const date = typeof timestamp === "string" ? new Date(timestamp) : null;
    if (!date || !Number.isFinite(date.getTime()) || date.toISOString() !== timestamp) {
      return deny(res, { status: 400, code: "ARCHIVE_TIMESTAMP_REQUIRED", error: "Provide the archive timestamp from this workspace" });
    }
    expectedArchivedAt = date;
    passwordHash = await confirmWithPassword(req, res, "RESTORE_WORKSPACE");
    if (!passwordHash) return;
  }
  const workspace = await lifecycleTransaction(async (tx) => {
    const actor = await currentActor(tx, req, res, passwordHash);
    if (!actor) return { status: 401, code: "REAUTHENTICATION_REQUIRED", error: "Sign in again to confirm" };
    if (actor.internalRole !== "USER") return { status: 403, error: "SEO user access required" };
    if (archived) {
      const owner = await tx.workspaceMember.findFirst({
        where: { workspaceId, userId: res.locals.account.id, role: "OWNER", workspace: { status: "ACTIVE" } },
        select: { userId: true },
      });
      if (!owner) return null;
      const active = await tx.scanJob.findFirst({
        where: { batch: { workspaceId }, scanStatus: { in: ["QUEUED", "PROCESSING"] } },
        select: { id: true },
      });
      if (active) return { status: 409, error: "Wait for active scans to finish" };
    }
    const updated = await tx.workspace.updateMany({
      where: {
        id: workspaceId, status: archived ? "ACTIVE" : "ARCHIVED", archivedAt: expectedArchivedAt,
        members: { some: { userId: res.locals.account.id, role: "OWNER" } },
      },
      data: { status, archivedAt: archived ? new Date() : null },
    });
    if (!updated.count) return null;
    if (archived) {
      await tx.workspaceInvite.updateMany({
        where: { workspaceId, acceptedAt: null, revokedAt: null }, data: { revokedAt: new Date() },
      });
    }
    return tx.workspace.findUnique({ where: { id: workspaceId }, select: workspaceFields });
  });
  if (!workspace) return deny(res, workspaceChanged);
  if (workspace.error) return deny(res, workspace);
  logSecurity(req, res, {
    event_type: archived ? "WORKSPACE_ARCHIVED" : "WORKSPACE_RESTORED",
    action: archived ? "ARCHIVE_WORKSPACE" : "RESTORE_WORKSPACE",
  });
  return res.json({ workspace: describeWorkspace(workspace, "OWNER", res.locals.account.internalRole) });
}

router.post("/workspaces/:workspaceId/archive", requireAccount, requireSeoUser, requireWorkspaceOwner, (req, res) =>
  setWorkspaceStatus(req, res, "ARCHIVED"));

router.post("/workspaces/:workspaceId/restore", requireAccount, requireSeoUser, requireWorkspaceOwner, (req, res) =>
  setWorkspaceStatus(req, res, "ACTIVE"));

// Deletion removes the workspace and the scans saved to it, so it is refused
// while other people still belong to it, and the owner must type its name.
router.delete("/workspaces/:workspaceId", requireAccount, requireSeoUser, requireWorkspaceOwner, async (req, res) => {
  const workspaceId = res.locals.workspaceId;
  if (typeof req.body?.confirmName !== "string" || req.body.confirmName.trim() !== res.locals.workspace.name) {
    return res.status(400).json({ error: "Type the workspace name exactly to confirm" });
  }
  const outcome = await lifecycleTransaction(async (tx) => {
    const actor = await currentActor(tx, req, res);
    if (!actor) return { status: 401, code: "REAUTHENTICATION_REQUIRED", error: "Sign-in required" };
    if (actor.internalRole !== "USER") return { status: 403, error: "SEO user access required" };
    const owner = await tx.workspaceMember.findFirst({
      where: { workspaceId, userId: res.locals.account.id, role: "OWNER", workspace: { name: req.body.confirmName.trim() } },
      select: { userId: true },
    });
    if (!owner) return { code: "OWNER_CHANGED", error: "Workspace ownership or name has changed" };
    const others = await tx.workspaceMember.findFirst({ where: { workspaceId, role: { not: "OWNER" } }, select: { userId: true } });
    if (others) return { code: "WORKSPACE_HAS_MEMBERS", error: "Remove the other members first, or transfer ownership instead" };
    const active = await tx.scanJob.findFirst({
      where: { batch: { workspaceId }, scanStatus: { in: ["QUEUED", "PROCESSING"] } }, select: { id: true },
    });
    if (active) return { code: "ACTIVE_SCAN", error: "Wait for active scans to finish" };
    const batches = await tx.urlBatch.deleteMany({ where: { workspaceId } });
    await tx.workspace.delete({ where: { id: workspaceId } });
    return { batches: batches.count };
  });
  if (outcome.error) return rejectTransition(req, res, "DELETE_WORKSPACE", outcome);
  const removed = outcome.batches;
  logSecurity(req, res, { event_type: "WORKSPACE_DELETED", action: "DELETE_WORKSPACE", metadata: { batches_removed: removed } });
  return res.sendStatus(204);
});

router.post("/workspaces/:workspaceId/transfer", requireAccount, requireSeoUser, requireWorkspaceOwner, async (req, res) => {
  const { userId: newOwnerId } = req.body ?? {};
  const ownerId = res.locals.account.id;
  const workspaceId = res.locals.workspaceId;
  if (!Number.isInteger(newOwnerId) || newOwnerId < 1 || newOwnerId > 2147483647) {
    return res.status(400).json({ error: "Choose the member who becomes the new owner" });
  }
  if (newOwnerId === ownerId) return res.status(409).json({ error: "You already own this workspace" });

  const action = "TRANSFER_OWNERSHIP";
  const passwordHash = await confirmWithPassword(req, res, action);
  if (!passwordHash) return;

  const moved = await lifecycleTransaction(async (tx) => {
    const former = await currentActor(tx, req, res, passwordHash);
    if (!former) return { status: 401, code: "REAUTHENTICATION_REQUIRED", error: "Sign in again to confirm" };
    if (former.internalRole !== "USER") return { status: 403, error: "SEO user access required" };
    const owned = await tx.workspace.findFirst({ where: activeOwner(workspaceId, ownerId), select: { name: true } });
    if (!owned) return workspaceChanged;
    const [target] = await tx.$queryRaw`
      SELECT user_id, role FROM workspace_member WHERE workspace_id = ${workspaceId} AND user_id = ${newOwnerId} FOR UPDATE
    `;
    const next = target && await tx.user.findFirst({
      where: { id: newOwnerId, accountStatus: "ACTIVE", internalRole: "USER" }, select: { email: true, fullName: true },
    });
    if (!next) return { status: 404, code: "ACTIVE_MEMBER_REQUIRED", error: "Active workspace member not found" };
    const demoted = await tx.workspaceMember.updateMany({
      where: { workspaceId, userId: ownerId, role: "OWNER" }, data: { role: "MEMBER" },
    });
    if (!demoted.count) return { code: "OWNER_CHANGED", error: "Workspace ownership has changed" };
    await tx.workspaceMember.update({ where: { workspaceId_userId: { workspaceId, userId: newOwnerId } }, data: { role: "OWNER" } });
    const cancelled = await cancelAssignments(tx, {
      assigneeId: newOwnerId,
      scanResult: { job: { batch: { workspaceId } } },
    }, "ASSIGNEE_BECAME_OWNER", ownerId);
    return { former, next, name: owned.name, previousRole: target.role, cancelledCount: cancelled.count };
  });
  if (moved.error) return rejectTransition(req, res, action, moved);

  logSecurity(req, res, {
    event_type: "WORKSPACE_OWNERSHIP_TRANSFERRED", action,
    metadata: { workspace_id: workspaceId, new_owner_user_id: newOwnerId, new_owner_previous_role: moved.previousRole,
      former_owner_role: "MEMBER", assignments_cancelled: moved.cancelledCount },
  });

  const { former, next, name } = moved;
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
router.patch("/workspaces/:workspaceId/permissions", requireAccount, requireSeoUser, async (req, res) => {
  const workspaceId = parseUserOrWorkspaceId(req.params.workspaceId);
  if (!workspaceId) return res.status(400).json({ error: "Invalid workspace ID" });
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body) || !Object.keys(body).length ||
      !Object.entries(body).every(([key, value]) => Object.hasOwn(memberPermissionSelect, key) && typeof value === "boolean")) {
    return res.status(400).json({ error: "Supply one or more supported member permission fields as booleans." });
  }
  const outcome = await scanWrite(req, res, async (tx, userId) => {
    const membership = await tx.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
      select: { role: true, workspace: { select: workspaceFields } },
    });
    if (!membership) return notFound("Workspace");
    if (membership.role !== "OWNER") return { status: 403, code: "WORKSPACE_OWNER_REQUIRED", error: "Only the workspace owner can edit permissions." };
    if (membership.workspace.status !== "ACTIVE") {
      return { status: 409, code: "WORKSPACE_ARCHIVED", error: "This workspace is archived and read-only. Restore it first." };
    }
    const previous = Object.fromEntries(Object.keys(body).map((key) => [key, membership.workspace[key]]));
    if (Object.keys(body).every((key) => body[key] === previous[key])) return { workspace: membership.workspace };
    const workspace = await tx.workspace.update({ where: { id: workspaceId }, data: body, select: workspaceFields });
    return { workspace, previous };
  });
  if (outcome.error) {
    if (outcome.status === 403) logDenied(req, res, workspaceId, "NOT_WORKSPACE_OWNER");
    return deny(res, outcome);
  }
  if (outcome.previous) logEvent("system_events", {
    event_type: "WORKSPACE_PERMISSIONS_UPDATED", severity: "INFO", source_service: "api",
    action: "UPDATE_WORKSPACE_PERMISSIONS", status: "SUCCESS", workspace_id: workspaceId,
    actor_user_id: res.locals.account.id, correlation_id: res.locals.correlationId,
    metadata: { previous: outcome.previous, current: body },
  });
  return res.json({ workspace: describeWorkspace(outcome.workspace, "OWNER") });
});

// <---- Workspace Settings, Archive, Delete and Transfer END ---->


// <---- Workspace Review Assignments START ---->
// Modified by: Amiel Chavez
// Modified date: 20261122
function assignmentTarget(req, res, next) {
  const workspaceId = parseUserOrWorkspaceId(req.params.workspaceId);
  const scanResultId = parseUserOrWorkspaceId(req.params.resultId);
  if (!workspaceId || !scanResultId) return res.status(400).json({ error: "Invalid workspace or result ID" });
  res.locals.assignmentTarget = { workspaceId, scanResultId };
  return next();
}

function assignmentWrite(req, res, operation) {
  return scanWrite(req, res, async (tx, userId) => {
    const { workspaceId, scanResultId } = res.locals.assignmentTarget;
    const failure = await workspaceAccess(tx, workspaceId, userId, "assign");
    if (failure) {
      if (failure.status === 403) logDenied(req, res, workspaceId, "NOT_OWNER_OR_ADMIN");
      return failure;
    }
    const result = await tx.scanResult.findFirst({
      where: { id: scanResultId, job: { batch: { workspaceId } } },
      select: { checkedAt: true },
    });
    if (!result) return notFound("Scan result");
    if (!result.checkedAt) return { status: 409, error: "Scan result is still processing" };
    return operation(tx, { workspaceId, scanResultId, userId });
  });
}

const assignmentPath = "/workspaces/:workspaceId/results/:resultId/assignment";

router.put(assignmentPath, requireAccount, requireSeoUser, assignmentTarget, async (req, res) => {
  const { assigneeId, restart = false } = req.body ?? {};
  if (!Number.isInteger(assigneeId) || assigneeId < 1 || assigneeId > 2147483647) {
    return res.status(400).json({ error: "Provide a valid assignee account ID" });
  }
  if (typeof restart !== "boolean") return res.status(400).json({ error: "Restart must be a boolean" });

  const assignment = await assignmentWrite(req, res, async (tx, { workspaceId, scanResultId, userId }) => {
    const assignee = await tx.workspaceMember.findFirst({
      where: { workspaceId, userId: assigneeId, user: { accountStatus: "ACTIVE", internalRole: "USER" } },
      select: { role: true, workspace: { select: memberPermissionSelect } },
    });
    if (!assignee) return notFound("Active workspace assignee");
    const failure = workspaceRoleDenied(assignee.workspace, assignee.role, "review");
    if (failure) return { ...failure, error: "The selected assignee cannot review in this workspace." };
    const latest = await tx.reviewAssignment.findFirst({ where: { scanResultId }, orderBy: { id: "desc" } });
    if (latest?.assigneeId === assigneeId &&
        (latest.status === "OPEN" || (latest.status === "COMPLETED" && !restart))) {
      return latest;
    }
    const now = new Date();
    if (latest?.status === "OPEN") {
      await cancelAssignments(tx, { id: latest.id }, "REASSIGNED", userId, now);
    }
    return tx.reviewAssignment.create({ data: { scanResultId, assigneeId, assignedById: userId, assignedAt: now } });
  });
  if (assignment.error) return deny(res, assignment);
  return res.json({ assignment });
});

router.delete(assignmentPath, requireAccount, requireSeoUser, assignmentTarget, async (req, res) => {
  const result = await assignmentWrite(req, res, async (tx, { scanResultId, userId }) => {
    const latest = await tx.reviewAssignment.findFirst({ where: { scanResultId }, orderBy: { id: "desc" } });
    if (!latest) return notFound("Review assignment");
    if (latest.status === "COMPLETED") return { status: 409, error: "Review assignment is already completed" };
    if (latest.status === "OPEN") await cancelAssignments(tx, { id: latest.id }, "CANCELLED_BY_MANAGER", userId);
    return latest;
  });
  if (result.error) return deny(res, result);
  return res.sendStatus(204);
});

router.get(assignmentPath, requireAccount, requireSeoUser, assignmentTarget, async (_req, res) => {
  const { workspaceId, scanResultId } = res.locals.assignmentTarget;
  const userId = res.locals.account.id;
  const result = await prisma.scanResult.findFirst({
    where: { id: scanResultId, job: { batch: { workspaceId, workspace: workspaceMembership(userId) } } },
    select: {
      reviewAssignments: {
        where: { OR: [
          { assigneeId: userId },
          { scanResult: { job: { batch: { workspace: { members: { some: { userId, role: { in: ["OWNER", "ADMIN"] } } } } } } } },
        ] },
        orderBy: { id: "desc" },
      },
    },
  });
  if (!result) return deny(res, notFound("Scan result"));
  return res.json({ assignments: result.reviewAssignments });
});

router.get("/review-assignments", requireAccount, requireSeoUser, async (req, res) => {
  const status = req.query.status;
  if (status !== undefined && !["OPEN", "COMPLETED", "CANCELLED", "ALL"].includes(status)) {
    return res.status(400).json({ error: "Invalid assignment status filter" });
  }
  const assigneeId = res.locals.account.id;
  const assignments = await prisma.reviewAssignment.findMany({
    where: {
      assigneeId,
      status: status === "ALL" ? undefined : status ?? { in: ["OPEN", "COMPLETED"] },
      scanResult: { job: { batch: { workspace: workspaceMembership(assigneeId) } } },
    },
    orderBy: [{ assignedAt: "desc" }, { id: "desc" }],
    include: {
      scanResult: { select: {
        scanJobId: true,
        url: { select: { originalUrl: true } },
        job: { select: { batch: { select: { workspaceId: true, workspace: workspaceActionSelect(assigneeId) } } } },
      } },
    },
  });
  return res.json({
    assignments: assignments.map(({ scanResult, ...assignment }) => ({
      ...assignment,
      scanJobId: scanResult.scanJobId,
      workspaceId: scanResult.job.batch.workspaceId,
      workspaceStatus: scanResult.job.batch.workspace.status,
      reviewPaused: assignment.status === "OPEN" && (
        scanResult.job.batch.workspace.status !== "ACTIVE" ||
        Boolean(workspaceRoleDenied(scanResult.job.batch.workspace, scanResult.job.batch.workspace.members[0]?.role, "review"))
      ),
      originalUrl: scanResult.url.originalUrl,
    })),
  });
});
// <---- Workspace Review Assignments END ---->


// <---- Workspace Invitations START ---->
// Modified by: Amiel Chavez
// Modified date: 20261122
const inviteLifetimeMs = 24 * 60 * 60 * 1000;
const { rateWindow } = require("../lib/mailRateLimit");
const allowInviteCreation = rateWindow(30, 60 * 60_000);
const allowInviteAcceptance = rateWindow(30, 60_000);

router.post("/workspaces/:workspaceId/invitations", requireAccount, requireSeoUser, requireWorkspaceOwner, requireActiveWorkspace, async (req, res) => {
  const body = req.body ?? {};
  const normalizedEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (Object.hasOwn(body, "inviteeId") || Object.hasOwn(body, "userId") ||
      normalizedEmail.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return res.status(400).json({ code: "WORKSPACE_INVITEE_EMAIL_REQUIRED", error: "Provide the recipient's email address only" });
  }

  const workspaceId = res.locals.workspaceId;
  if (!allowInviteCreation(res.locals.account.id)) {
    return res.status(429).json({ error: "Too many invitations. Try again later." });
  }
  const invitee = await prisma.user.findFirst({
    where: { email: normalizedEmail, accountStatus: "ACTIVE", internalRole: "USER" },
    select: { id: true, email: true, fullName: true, workspaceMemberships: { where: { workspaceId }, select: { workspaceId: true } } },
  });
  if (!invitee) {
    return res.status(404).json({
      code: "WORKSPACE_INVITEE_UNAVAILABLE", error: "No eligible TraceLink account is available for this email.",
    });
  }
  if (invitee.workspaceMemberships.length) {
    return res.status(409).json({ error: "Account is already a workspace member" });
  }
  const token = randomBytes(32).toString("base64url");
  const result = await lifecycleTransaction(async (tx) => {
    const actor = await currentActor(tx, req, res);
    if (!actor || actor.internalRole !== "USER") return { error: "Active SEO access required" };
    const activeInvitee = await tx.user.findFirst({ where: { id: invitee.id, email: normalizedEmail, accountStatus: "ACTIVE", internalRole: "USER" }, select: { id: true } });
    const owner = await tx.workspaceMember.findFirst({ where: { workspaceId, userId: res.locals.account.id, role: "OWNER" }, select: { userId: true } });
    if (!activeInvitee || !owner) return { error: "An active owner and invitee are required" };
    // Serialize invitation creation and acceptance for this workspace.
    const [workspace] = await tx.$queryRaw`
      SELECT workspace_status AS status FROM workspace WHERE workspace_id = ${workspaceId} FOR UPDATE
    `;
    if (workspace?.status !== "ACTIVE") return { error: "Workspace is not active" };
    const member = await tx.workspaceMember.findFirst({
      where: { workspaceId, userId: invitee.id },
      select: { userId: true },
    });
    if (member) return { error: "Account is already a workspace member" };
    const pending = await tx.workspaceInvite.findFirst({
      where: { workspaceId, inviteeId: invitee.id, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true },
    });
    if (pending) return { error: "This person already has a pending invitation. Revoke it first to send a new one." };
    const invitation = await tx.workspaceInvite.create({
      data: { workspaceId, inviteeId: invitee.id, inviteeEmail: normalizedEmail, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + inviteLifetimeMs) },
      select: { id: true, workspaceId: true, inviteeId: true, expiresAt: true },
    });
    return { invitation };
  });
  if (result.error) return res.status(409).json({ error: result.error });
  const { invitation } = result;
  logSecurity(req, res, { event_type: "INVITATION_CREATED", action: "CREATE_INVITATION", metadata: { invitation_id: invitation.id, invitee_user_id: invitee.id } });

  const emailed = await sendMail({
    to: invitee.email,
    kind: "WORKSPACE_INVITATION",
    subject: "You're invited to a TraceLink workspace",
    text: `Hello ${invitee.fullName},\n\n${res.locals.account.fullName} invited you to the TraceLink workspace "${res.locals.workspace.name}". Sign in and open this link within 24 hours to join:\n${webLink(`/workspaces?invite=${token}`)}\n\nOr paste this code under Workspaces > Join with a code:\n${token}`,
  });
  return res.status(201).set("Cache-Control", "no-store").json({ invitation, token, emailed });
});

router.delete("/workspaces/:workspaceId/invitations/:inviteId", requireAccount, requireSeoUser, requireWorkspaceOwner, async (req, res) => {
  const id = parseUserOrWorkspaceId(req.params.inviteId);
  if (!id) return res.status(400).json({ error: "Invalid invitation ID" });

  const result = await scanWrite(req, res, async (tx, userId) => {
    const workspaceId = res.locals.workspaceId;
    if (!await tx.workspace.findFirst({ where: activeOwner(workspaceId, userId), select: { id: true } })) {
      return workspaceChanged;
    }
    const { count } = await tx.workspaceInvite.updateMany({
      where: { id, workspaceId, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return count ? {} : notFound("Pending invitation");
  });
  if (result.error) return deny(res, result);
  logSecurity(req, res, { event_type: "INVITATION_REVOKED", action: "REVOKE_INVITATION", metadata: { invitation_id: id } });
  return res.sendStatus(204);
});

router.post("/workspace-invitations/accept", requireAccount, requireSeoUser, async (req, res) => {
  const token = req.body?.token;
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return res.status(400).json({ error: "Provide a valid invitation token" });
  }

  const inviteeId = res.locals.account.id;
  if (!allowInviteAcceptance(inviteeId)) {
    return res.status(429).set("Retry-After", "60").json({ error: "Too many invitation attempts. Try again in a minute." });
  }
  const tokenHash = hashToken(token);
  let member;
  try {
    member = await lifecycleTransaction(async (tx) => {
      const actor = await currentActor(tx, req, res);
      if (!actor || actor.internalRole !== "USER") return null;
      const invite = await tx.workspaceInvite.findUnique({
        where: { tokenHash, inviteeId, inviteeEmail: actor.email },
        select: { workspaceId: true },
      });
      if (!invite) return null;
      const [workspace] = await tx.$queryRaw`
        SELECT workspace_status AS status FROM workspace WHERE workspace_id = ${invite.workspaceId} FOR UPDATE
      `;
      if (workspace?.status !== "ACTIVE") return null;
      const owner = await tx.workspaceMember.findFirst({
        where: { workspaceId: invite.workspaceId, role: "OWNER", user: { accountStatus: "ACTIVE", internalRole: "USER" } }, select: { userId: true },
      });
      if (!owner) return null;
      const now = new Date();
      const { count } = await tx.workspaceInvite.updateMany({
        where: { tokenHash, inviteeId, revokedAt: null, acceptedAt: null, expiresAt: { gt: now } },
        data: { acceptedAt: now },
      });
      if (!count) return null;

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
    return res.status(404).json({ code: "INVALID_OR_EXPIRED_INVITATION", error: "Active invitation not found" });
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

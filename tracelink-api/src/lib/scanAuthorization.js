const { currentActor, lifecycleTransaction } = require("./accountLifecycle");

const signInRequired = { status: 401, error: "Sign-in required" };
const seoRequired = { status: 403, error: "SEO user access required" };
const archivedWorkspace = { status: 409, code: "WORKSPACE_ARCHIVED", error: "This workspace is archived and read-only. Restore it first." };
const workspaceRoles = ["OWNER", "ADMIN", "MEMBER"];
const assignmentManagers = ["OWNER", "ADMIN"];

const permissionFields = {
  submit: "memberCanSubmitScans",
  refresh: "memberCanRefreshScans",
  review: "memberCanReview",
  export: "memberCanExport",
};
const memberPermissionSelect = Object.fromEntries(Object.values(permissionFields).map((field) => [field, true]));

function workspaceRoleDenied(workspace, role, action) {
  if (!workspace) return;
  if (!workspaceRoles.includes(role)) return notFound("Workspace");
  if (role === "OWNER" && action !== "export") {
    return { status: 403, code: "WORKSPACE_OWNER_DELEGATION_REQUIRED",
      error: "Delegate this action to an eligible workspace admin or member." };
  }
  if (role !== "MEMBER" || workspace[permissionFields[action]]) return;
  return { status: 403, code: "WORKSPACE_PERMISSION_DISABLED", permission: permissionFields[action],
    error: "The workspace owner has disabled this action for members." };
}

function workspaceAction(workspace, role, action) {
  return writableWorkspace(workspace) ?? workspaceRoleDenied(workspace, role, action);
}

function workspaceActionSelect(userId) {
  return { select: {
    status: true, ...memberPermissionSelect,
    members: { where: { userId }, select: { role: true } },
  } };
}

const notFound = (resource) => ({ status: 404, error: `${resource} not found` });
const deny = (res, { status, error, code, permission }) => res.status(status).json({ error, code, permission });

function requireSeoUser(_req, res, next) {
  const account = res.locals.account;
  if (!account) return deny(res, signInRequired);
  if (account.internalRole !== "USER") return deny(res, seoRequired);
  return next();
}

function workspaceMembership(userId) {
  return { members: { some: { userId, role: { in: workspaceRoles } } } };
}

function batchScope(userId) {
  return {
    OR: [
      { workspaceId: null, uploadedByUserId: userId },
      { workspace: workspaceMembership(userId) },
    ],
  };
}

function accessibleJobWhere(userId) {
  return {
    OR: [
      {
        batch: { workspaceId: null, uploadedByUserId: userId },
        OR: [{ initiatedByUserId: userId }, { revalidationDepth: { gt: 0 } }],
      },
      { batch: { workspace: workspaceMembership(userId) } },
    ],
  };
}

function cacheScope(userId) {
  return {
    OR: [
      { workspaceId: null, ownerUserId: userId },
      { workspace: workspaceMembership(userId) },
    ],
  };
}

async function workspaceAccess(db, workspaceId, userId, action) {
  const roles = { read: workspaceRoles, submit: workspaceRoles, assign: assignmentManagers };
  if (!Object.hasOwn(roles, action)) throw new Error("Unknown scan authorization action");
  const membership = await db.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
    select: { role: true, workspace: { select: { status: true, ...memberPermissionSelect } } },
  });
  if (!membership || !workspaceRoles.includes(membership.role)) return notFound("Workspace");
  if (!roles[action].includes(membership.role)) {
    return { status: 403, code: "REVIEW_ASSIGNMENT_MANAGER_REQUIRED", error: "Only workspace owners and admins can manage review assignments" };
  }
  if (action === "submit") return workspaceAction(membership.workspace, membership.role, action);
  if (action === "assign") return writableWorkspace(membership.workspace);
}

function writableWorkspace(workspace) {
  if (workspace && workspace.status !== "ACTIVE") return archivedWorkspace;
}

function scanWrite(req, res, operation, options) {
  return lifecycleTransaction(async (tx) => {
    const actor = await currentActor(tx, req, res);
    if (!actor) return signInRequired;
    if (actor.internalRole !== "USER") return seoRequired;
    return operation(tx, actor.id);
  }, options);
}

module.exports = {
  requireSeoUser, batchScope, accessibleJobWhere, cacheScope, workspaceAccess, writableWorkspace,
  scanWrite, deny, notFound, workspaceMembership, memberPermissionSelect,
  workspaceAction, workspaceActionSelect, workspaceRoleDenied,
};

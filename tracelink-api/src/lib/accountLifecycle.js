const prisma = require("./prisma");
const { hashToken, readToken } = require("./accountSession");
const { logSecurity } = require("./logger");
const { rateWindow } = require("./mailRateLimit");
const { verifyPassword } = require("./password");
const { sendMail } = require("./mailer");

const { cancelAssignments } = require("./reviewAssignment");

const allowConfirmation = rateWindow(10, 60_000);

function lifecycleTransaction(operation, { timeout = 15000 } = {}) {
  return prisma.$transaction(async (tx) => {
    // Every participant acquires this transaction lock before taking row locks.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(1845087321, 2)`;
    return operation(tx);
  }, { timeout });
}

async function currentActor(tx, req, res, expectedHash) {
  const id = res.locals.account.id;
  const [locked] = await tx.$queryRaw`SELECT user_id FROM "user" WHERE user_id = ${id} FOR UPDATE`;
  if (!locked) return null;
  const actor = await tx.user.findFirst({
    where: {
      id, accountStatus: "ACTIVE", passwordHash: expectedHash,
      sessions: { some: { tokenHash: hashToken(readToken(req)), expiresAt: { gt: new Date() } } },
    },
  });
  return actor;
}

async function confirmWithPassword(req, res, action) {
  const { password } = req.body ?? {};
  if (typeof password !== "string" || password.length < 12 || password.length > 128) {
    res.status(400).json({ error: "Enter your current password to confirm" });
    return null;
  }
  const id = res.locals.account.id;
  if (!allowConfirmation(id)) {
    res.status(429).set("Retry-After", "60").json({ error: "Too many confirmation attempts" });
    return null;
  }
  const user = await prisma.user.findUnique({ where: { id }, select: { passwordHash: true } });
  if (await verifyPassword(password, user?.passwordHash)) return user.passwordHash;
  logSecurity(req, res, {
    event_type: "ACCOUNT_REAUTHENTICATION_FAILED", severity: "WARNING", action,
    status: "FAILURE", reason: "CURRENT_PASSWORD_INCORRECT",
  });
  res.status(401).json({ error: "Current password is incorrect" });
  return null;
}

async function losesLastAdmin(tx, user, role, status) {
  if (user.internalRole !== "ADMIN" || user.accountStatus !== "ACTIVE" ||
      (role === "ADMIN" && status === "ACTIVE")) return false;
  return !await tx.user.findFirst({
    where: { id: { not: user.id }, internalRole: "ADMIN", accountStatus: "ACTIVE" },
    select: { id: true },
  });
}

async function deactivationBlock(tx, user, role, status) {
  if (await losesLastAdmin(tx, user, role, status)) {
    return { code: "LAST_ACTIVE_ADMIN", error: "TraceLink needs at least one active administrator" };
  }
  const userId = user.id;
  const workspaces = await tx.workspace.findMany({
    where: {
      AND: [
        { members: { some: { userId, role: "OWNER" } } },
        { members: { some: { userId: { not: userId } } } },
      ],
    },
    select: { id: true, name: true },
    take: 25,
  });
  if (workspaces.length) {
    return { code: "TRANSFER_OWNERSHIP_REQUIRED", error: "Transfer ownership of shared workspaces first", workspaces };
  }
  const activeScan = await tx.scanJob.findFirst({
    where: {
      scanStatus: { in: ["QUEUED", "PROCESSING"] },
      OR: [
        { initiatedByUserId: userId },
        { revalidationDepth: { gt: 0 }, batch: { workspaceId: null, uploadedByUserId: userId } },
        ...(status === "DELETED" ? [{
          batch: { workspace: { members: { some: { userId, role: "OWNER" } } } },
        }] : []),
      ],
    },
    select: { id: true },
  });
  if (activeScan) return { code: "ACTIVE_SCAN", error: "Wait for active scans to finish" };

  return supportAssignmentBlock(tx, userId);
}

async function supportAssignmentBlock(tx, userId) {
  const unresolvedTicket = await tx.supportTicket.findFirst({
    where: { assigneeId: userId, status: { not: "RESOLVED" } }, select: { id: true },
  });
  if (unresolvedTicket) return { code: "ACTIVE_SUPPORT_ASSIGNMENT", error: "Reassign or resolve open support tickets first" };
  return null;
}

async function revokeCredentials(tx, userId, now) {
  await tx.accountSession.deleteMany({ where: { userId } });
  await tx.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } });
}

async function releaseWork(tx, userId, now) {
  await cancelAssignments(tx, { assigneeId: userId }, "ASSIGNEE_INELIGIBLE", null, now);
  await tx.workspaceInvite.updateMany({
    where: {
      acceptedAt: null, revokedAt: null,
      OR: [
        { inviteeId: userId },
        { workspace: { members: { some: { userId, role: "OWNER" } } } },
      ],
    },
    data: { revokedAt: now },
  });
}

function rejectTransition(req, res, action, result) {
  const { status = 409, ...body } = result;
  logSecurity(req, res, {
    event_type: "ACCOUNT_LIFECYCLE_REJECTED", severity: "WARNING", action, status: "DENIED",
    reason: body.code, metadata: { target_user_id: Number(req.params.userId) || res.locals.account.id },
  });
  return res.status(status).json(body);
}

function notifyLifecycle(email, status) {
  const verb = { ARCHIVED: "archived", ACTIVE: "restored", DELETED: "closed", SUSPENDED: "suspended" }[status];
  return sendMail({
    to: email, kind: "ACCOUNT_LIFECYCLE", subject: `Your TraceLink account was ${verb}`,
    text: `Your TraceLink account was ${verb}. If this change was unexpected, contact your TraceLink administrator.`,
  });
}

module.exports = {
  lifecycleTransaction, currentActor, confirmWithPassword, losesLastAdmin, deactivationBlock, supportAssignmentBlock,
  revokeCredentials, releaseWork, rejectTransition, notifyLifecycle,
};

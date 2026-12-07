// Author: Amiel Chavez
// Created date: 20261122
const { randomBytes, scrypt, timingSafeEqual } = require("node:crypto");
const { promisify } = require("node:util");
const express = require("express");
const prisma = require("../lib/prisma");
const { hashToken, readToken, requireAccount } = require("../lib/accountSession");
const { emailFingerprint, logSecurity } = require("../lib/logger");

const router = express.Router();
const deriveKey = promisify(scrypt);
const sessionDurationMs = 24 * 60 * 60 * 1000;
// internalRole lets the web app show support-only screens; the API still
// enforces it on every support route.
const accountFields = { id: true, fullName: true, email: true, accountStatus: true, internalRole: true };

// <---- Account Credentials START ---->
function parseCredentials(body) {
  const { email, password } = body ?? {};
  if (typeof email !== "string" || typeof password !== "string" ||
      password.length < 12 || password.length > 128) return null;

  const normalizedEmail = email.trim().toLowerCase();
  if (normalizedEmail.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) return null;
  return { email: normalizedEmail, password };
}

async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const key = await deriveKey(password, salt, 64);
  return `scrypt:${salt}:${key.toString("hex")}`;
}

async function verifyPassword(password, hash) {
  const match = /^scrypt:([a-f0-9]{32}):([a-f0-9]{128})$/.exec(hash ?? "");
  const salt = match?.[1] ?? "0".repeat(32);
  const expected = Buffer.from(match?.[2] ?? "0".repeat(128), "hex");
  const key = await deriveKey(password, salt, 64);
  return timingSafeEqual(key, expected) && Boolean(match);
}

router.post("/auth/register", async (req, res) => {
  const credentials = parseCredentials(req.body);
  const fullName = typeof req.body?.fullName === "string" ? req.body.fullName.trim() : "";
  if (!credentials || !fullName || fullName.length > 150) {
    return res.status(400).json({ error: "Provide a name, valid email, and password of 12 to 128 characters" });
  }

  const passwordHash = await hashPassword(credentials.password);
  try {
    const account = await prisma.user.create({
      data: { fullName, email: credentials.email, passwordHash },
      select: accountFields,
    });
    logSecurity(req, res, { event_type: "ACCOUNT_REGISTERED", action: "REGISTER", actor_user_id: account.id });
    return res.status(201).json({ account });
  } catch (error) {
    if (error.code !== "P2002") throw error;
    logSecurity(req, res, {
      event_type: "ACCOUNT_REGISTER_FAILED",
      severity: "WARNING",
      action: "REGISTER",
      status: "FAILURE",
      reason: "EMAIL_ALREADY_REGISTERED",
      metadata: { email_fingerprint: emailFingerprint(credentials.email) },
    });
    return res.status(409).json({ error: "An account already exists for this email" });
  }
});
// <---- Account Credentials END ---->

// <---- Account Sessions START ---->
router.post("/auth/login", async (req, res) => {
  const credentials = parseCredentials(req.body);
  if (!credentials) {
    logSecurity(req, res, {
      event_type: "LOGIN_FAILED", severity: "WARNING", action: "LOGIN", status: "FAILURE", reason: "INVALID_INPUT",
    });
    return res.status(401).json({ error: "Invalid email or password" });
  }

  const user = await prisma.user.findUnique({
    where: { email: credentials.email },
    select: { ...accountFields, passwordHash: true },
  });
  const valid = await verifyPassword(credentials.password, user?.passwordHash);
  if (!valid || user?.accountStatus !== "ACTIVE") {
    // The response stays generic; the log keeps the real reason.
    const reason = !user ? "UNKNOWN_ACCOUNT" : user.accountStatus !== "ACTIVE" ? "ACCOUNT_NOT_ACTIVE" : "WRONG_PASSWORD";
    logSecurity(req, res, {
      event_type: "LOGIN_FAILED",
      severity: "WARNING",
      action: "LOGIN",
      status: "FAILURE",
      reason,
      actor_user_id: user?.id,
      metadata: { email_fingerprint: emailFingerprint(credentials.email) },
    });
    return res.status(401).json({ error: "Invalid email or password" });
  }

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + sessionDurationMs);
  const session = await prisma.$transaction(async (tx) => {
    // Serialize session creation with password changes, then recheck the verified hash.
    const [current] = await tx.$queryRaw`
      SELECT password_hash, account_status FROM "user" WHERE user_id = ${user.id} FOR UPDATE
    `;
    if (current?.password_hash !== user.passwordHash || current.account_status !== "ACTIVE") return null;
    return tx.accountSession.create({
      data: { userId: user.id, tokenHash: hashToken(token), expiresAt },
    });
  });
  if (!session) {
    logSecurity(req, res, {
      event_type: "LOGIN_FAILED",
      severity: "WARNING",
      action: "LOGIN",
      status: "FAILURE",
      reason: "CREDENTIALS_CHANGED_DURING_LOGIN",
      actor_user_id: user.id,
    });
    return res.status(401).json({ error: "Invalid email or password" });
  }
  logSecurity(req, res, {
    event_type: "LOGIN_SUCCESS",
    action: "LOGIN",
    actor_user_id: user.id,
    metadata: { session_expires_at: expiresAt },
  });
  res.set("Cache-Control", "no-store");
  return res.json({ token, expiresAt });
});

router.get("/auth/me", requireAccount, (_req, res) => {
  return res.json({ account: res.locals.account });
});

router.post("/auth/logout", async (req, res) => {
  const token = readToken(req);
  if (!token) return res.status(401).json({ error: "Sign-in required" });

  const tokenHash = hashToken(token);
  const session = await prisma.accountSession.findFirst({ where: { tokenHash }, select: { userId: true } });
  await prisma.accountSession.deleteMany({ where: { tokenHash } });
  if (session) logSecurity(req, res, { event_type: "LOGOUT", action: "LOGOUT", actor_user_id: session.userId });
  return res.sendStatus(204);
});
// <---- Account Sessions END ---->

// <---- Account Profile and Password START ---->
// Modified by: Amiel Chavez
// Modified date: 20261122
router.patch("/auth/me", requireAccount, async (req, res) => {
  const fullName = typeof req.body?.fullName === "string" ? req.body.fullName.trim() : "";
  if (!fullName || fullName.length > 150 || fullName.includes("\0")) {
    return res.status(400).json({ error: "Provide a display name of 1 to 150 characters" });
  }

  const account = await prisma.user.update({
    where: { id: res.locals.account.id },
    data: { fullName },
    select: accountFields,
  });
  return res.json({ account });
});

router.patch("/auth/me/password", requireAccount, async (req, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  if (typeof currentPassword !== "string" || currentPassword.length < 12 || currentPassword.length > 128 ||
      typeof newPassword !== "string" || newPassword.length < 12 || newPassword.length > 128 ||
      currentPassword === newPassword) {
    return res.status(400).json({ error: "Provide your current password and a different password of 12 to 128 characters" });
  }

  const userId = res.locals.account.id;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  if (!await verifyPassword(currentPassword, user?.passwordHash)) {
    logSecurity(req, res, {
      event_type: "PASSWORD_CHANGE_FAILED",
      severity: "WARNING",
      action: "CHANGE_PASSWORD",
      status: "FAILURE",
      reason: "CURRENT_PASSWORD_INCORRECT",
    });
    return res.status(401).json({ error: "Current password is incorrect" });
  }

  const passwordHash = await hashPassword(newPassword);
  const changed = await prisma.$transaction(async (tx) => {
    const { count } = await tx.user.updateMany({
      where: { id: userId, passwordHash: user.passwordHash, accountStatus: "ACTIVE" },
      data: { passwordHash },
    });
    if (!count) return false;
    await tx.accountSession.deleteMany({ where: { userId } });
    return true;
  });
  if (!changed) {
    logSecurity(req, res, {
      event_type: "PASSWORD_CHANGE_FAILED",
      severity: "WARNING",
      action: "CHANGE_PASSWORD",
      status: "FAILURE",
      reason: "CREDENTIALS_CHANGED",
    });
    return res.status(409).json({ error: "Account credentials changed. Sign in again." });
  }
  logSecurity(req, res, {
    event_type: "PASSWORD_CHANGED",
    action: "CHANGE_PASSWORD",
    metadata: { other_sessions_ended: true },
  });
  return res.sendStatus(204);
});
// <---- Account Profile and Password END ---->


// <---- Account Archive and Delete START ---->
// Created date: 20261207
// SRS FR-1.6, FR-1.7, S8: both need the current password as confirmation.
// The retention policy is [TO CONFIRM] in the SRS, so deletion anonymizes the
// account and removes the person's own data, while shared workspace records
// (reviews, tickets, scans saved to a workspace) keep an anonymous author.
async function confirmWithPassword(req, res, action) {
  const password = req.body?.password;
  if (typeof password !== "string" || password.length < 12 || password.length > 128) {
    res.status(400).json({ error: "Enter your current password to confirm" });
    return null;
  }
  const userId = res.locals.account.id;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  if (!await verifyPassword(password, user?.passwordHash)) {
    logSecurity(req, res, {
      event_type: `${action}_FAILED`,
      severity: "WARNING",
      action,
      status: "FAILURE",
      reason: "CURRENT_PASSWORD_INCORRECT",
    });
    res.status(401).json({ error: "Current password is incorrect" });
    return null;
  }
  return userId;
}

// Workspaces this person owns that still have other members. Ownership must be
// transferred (UC-06) before the account can be deleted.
async function ownedWorkspacesWithMembers(userId) {
  const owned = await prisma.workspaceMember.findMany({
    where: { userId, role: "OWNER" },
    select: { workspace: { select: { id: true, name: true, _count: { select: { members: true } } } } },
  });
  return owned.map(({ workspace }) => workspace).filter((workspace) => workspace._count.members > 1);
}

router.post("/auth/me/archive", requireAccount, async (req, res) => {
  const userId = await confirmWithPassword(req, res, "ARCHIVE_ACCOUNT");
  if (!userId) return undefined;

  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { accountStatus: "ARCHIVED", statusChangedAt: new Date() } }),
    prisma.accountSession.deleteMany({ where: { userId } }),
    prisma.passwordResetToken.deleteMany({ where: { userId } }),
  ]);
  logSecurity(req, res, { event_type: "ACCOUNT_ARCHIVED", action: "ARCHIVE_ACCOUNT", metadata: { sessions_ended: true } });
  return res.sendStatus(204);
});

router.delete("/auth/me", requireAccount, async (req, res) => {
  if (req.body?.confirm !== "DELETE") {
    return res.status(400).json({ error: "Type DELETE to confirm" });
  }
  const userId = await confirmWithPassword(req, res, "DELETE_ACCOUNT");
  if (!userId) return undefined;

  const blocking = await ownedWorkspacesWithMembers(userId);
  if (blocking.length) {
    logSecurity(req, res, {
      event_type: "DELETE_ACCOUNT_BLOCKED",
      severity: "WARNING",
      action: "DELETE_ACCOUNT",
      status: "DENIED",
      reason: "OWNS_WORKSPACE_WITH_MEMBERS",
      metadata: { workspace_ids: blocking.map((workspace) => workspace.id) },
    });
    return res.status(409).json({
      error: "Transfer ownership of your shared workspaces first",
      workspaces: blocking.map(({ id, name }) => ({ id, name })),
    });
  }

  await prisma.$transaction(async (tx) => {
    // Workspaces owned alone go with the account, together with their scans.
    const solo = await tx.workspaceMember.findMany({ where: { userId, role: "OWNER" }, select: { workspaceId: true } });
    const soloIds = solo.map((row) => row.workspaceId);
    if (soloIds.length) {
      await tx.urlBatch.deleteMany({ where: { workspaceId: { in: soloIds } } });
      await tx.workspace.deleteMany({ where: { id: { in: soloIds } } });
    }
    await tx.urlBatch.deleteMany({ where: { uploadedByUserId: userId, workspaceId: null } });
    await tx.reviewAssignment.deleteMany({ where: { assigneeId: userId } });
    await tx.workspaceMember.deleteMany({ where: { userId } });
    await tx.workspaceInvite.deleteMany({ where: { inviteeId: userId } });
    await tx.accountSession.deleteMany({ where: { userId } });
    await tx.passwordResetToken.deleteMany({ where: { userId } });
    await tx.user.update({
      where: { id: userId },
      data: {
        fullName: "Deleted account",
        email: `deleted-${userId}@deleted.invalid`,
        passwordHash: "deleted",
        emailVerifiedAt: null,
        accountStatus: "DELETED",
        statusChangedAt: new Date(),
      },
    });
  });
  logSecurity(req, res, { event_type: "ACCOUNT_DELETED", action: "DELETE_ACCOUNT", metadata: { anonymized: true } });
  return res.sendStatus(204);
});
// <---- Account Archive and Delete END ---->


// <---- Password Reset START ---->
// Created date: 20261207
// SRS FR-1.4: an emailed link that works once, for 30 minutes. The response is
// the same whether or not the email has an account, so it cannot be used to
// find out who is registered.
const resetLifetimeMs = 30 * 60 * 1000;
const { sendMail, webLink } = require("../lib/mailer");
const { firstInWindow } = require("../lib/logger");

router.post("/auth/password-reset/request", async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (!email || email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "Enter a valid email address" });
  }

  const fingerprint = emailFingerprint(email);
  // One email per address every 2 minutes; extra requests get the same answer.
  if (firstInWindow(`reset:${fingerprint}`, 2 * 60 * 1000)) {
    const user = await prisma.user.findFirst({ where: { email, accountStatus: "ACTIVE" }, select: { id: true, fullName: true } });
    if (user) {
      const token = randomBytes(32).toString("base64url");
      await prisma.$transaction([
        prisma.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } }),
        prisma.passwordResetToken.create({
          data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + resetLifetimeMs) },
        }),
      ]);
      await sendMail({
        to: email,
        kind: "PASSWORD_RESET",
        subject: "Reset your TraceLink password",
        text: `Hello ${user.fullName},\n\nUse this link within 30 minutes to choose a new password:\n${webLink(`/reset-password?token=${token}`)}\n\nIf you didn't ask for this, ignore this email; your password stays the same.`,
      });
    }
    logSecurity(req, res, {
      event_type: "PASSWORD_RESET_REQUESTED",
      action: "REQUEST_PASSWORD_RESET",
      actor_user_id: user?.id,
      status: user ? "SUCCESS" : "IGNORED",
      metadata: { email_fingerprint: fingerprint },
    });
  }
  return res.status(202).json({ message: "If an account uses this email, a reset link is on its way." });
});

router.post("/auth/password-reset/confirm", async (req, res) => {
  const { token, newPassword } = req.body ?? {};
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token) ||
      typeof newPassword !== "string" || newPassword.length < 12 || newPassword.length > 128) {
    return res.status(400).json({ error: "Provide the reset link's token and a password of 12 to 128 characters" });
  }

  const passwordHash = await hashPassword(newPassword);
  const userId = await prisma.$transaction(async (tx) => {
    const now = new Date();
    const reset = await tx.passwordResetToken.findFirst({
      where: { tokenHash: hashToken(token), usedAt: null, expiresAt: { gt: now }, user: { accountStatus: "ACTIVE" } },
      select: { id: true, userId: true },
    });
    if (!reset) return null;
    const { count } = await tx.passwordResetToken.updateMany({ where: { id: reset.id, usedAt: null }, data: { usedAt: now } });
    if (!count) return null;
    await tx.user.update({ where: { id: reset.userId }, data: { passwordHash } });
    await tx.accountSession.deleteMany({ where: { userId: reset.userId } });
    return reset.userId;
  });

  if (!userId) {
    logSecurity(req, res, {
      event_type: "PASSWORD_RESET_FAILED",
      severity: "WARNING",
      action: "RESET_PASSWORD",
      status: "FAILURE",
      reason: "INVALID_OR_EXPIRED_LINK",
    });
    return res.status(400).json({ error: "This reset link is invalid or has expired. Ask for a new one." });
  }
  logSecurity(req, res, { event_type: "PASSWORD_RESET", action: "RESET_PASSWORD", actor_user_id: userId, metadata: { sessions_ended: true } });
  return res.sendStatus(204);
});
// <---- Password Reset END ---->


module.exports = router;
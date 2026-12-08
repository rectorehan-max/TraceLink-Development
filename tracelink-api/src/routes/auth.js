// Author: Amiel Chavez
// Created date: 20261122
const { randomBytes } = require("node:crypto");
const express = require("express");
const prisma = require("../lib/prisma");
const { hashToken, readToken, requireAccount } = require("../lib/accountSession");
const { emailFingerprint, logSecurity } = require("../lib/logger");

const router = express.Router();
const { hashPassword, verifyPassword } = require("../lib/password");
const { lifecycleTransaction, currentActor, confirmWithPassword, deactivationBlock,
  revokeCredentials, releaseWork, rejectTransition, notifyLifecycle } = require("../lib/accountLifecycle");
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
  if (normalizedEmail.length > 255 || normalizedEmail.endsWith("@deleted.invalid") || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) return null;
  return { email: normalizedEmail, password };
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

  const updated = await prisma.user.updateMany({
    where: { id: res.locals.account.id, accountStatus: "ACTIVE" },
    data: { fullName },
  });
  if (!updated.count) return res.status(401).json({ error: "Sign-in required" });
  const account = await prisma.user.findUnique({ where: { id: res.locals.account.id }, select: accountFields });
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
    await tx.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } });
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
function closeAccount(status) {
  return async (req, res) => {
    const deleted = status === "DELETED";
    const action = deleted ? "DELETE_ACCOUNT" : "ARCHIVE_ACCOUNT";
    if (deleted && req.body?.confirm !== "DELETE") {
      return res.status(400).json({ error: "Type DELETE to confirm" });
    }
    const passwordHash = await confirmWithPassword(req, res, action);
    if (!passwordHash) return;

    const result = await lifecycleTransaction(async (tx) => {
      const account = await currentActor(tx, req, res, passwordHash);
      if (!account) return { status: 401, code: "REAUTHENTICATION_REQUIRED", error: "Sign in again to confirm" };
      const block = await deactivationBlock(tx, account, account.internalRole, status);
      if (block) return block;

      const now = new Date();
      await revokeCredentials(tx, account.id, now);
      await releaseWork(tx, account.id, now);
      if (deleted) {
        // Keep the owner row and workspace records together for deferred disposition.
        await tx.workspace.updateMany({
          where: { status: "ACTIVE", members: { some: { userId: account.id, role: "OWNER" } } },
          data: { status: "ARCHIVED", archivedAt: now },
        });
        await tx.workspaceMember.deleteMany({ where: { userId: account.id, role: { not: "OWNER" } } });
      }
      await tx.user.update({
        where: { id: account.id },
        data: {
          accountStatus: status, statusChangedAt: now,
          ...(deleted && {
            fullName: "Deleted account",
            email: `closed-${randomBytes(16).toString("hex")}@deleted.invalid`,
            passwordHash: "deleted", emailVerifiedAt: null, internalRole: "USER",
          }),
        },
      });
      return { email: account.email };
    });
    if (result.error) return rejectTransition(req, res, action, result);
    logSecurity(req, res, {
      event_type: `ACCOUNT_${status}`, action, metadata: { sessions_ended: true, deidentified: deleted },
    });
    await notifyLifecycle(result.email, status);
    return res.sendStatus(204);
  };
}

router.post("/auth/me/archive", requireAccount, closeAccount("ARCHIVED"));
router.delete("/auth/me", requireAccount, closeAccount("DELETED"));
// <---- Account Archive and Delete END ---->


// <---- Password Reset START ---->
// Created date: 20261207
// SRS FR-1.4: an emailed link that works once, for 30 minutes. The response is
// the same whether or not the email has an account, so it cannot be used to
// find out who is registered.
const resetLifetimeMs = 30 * 60 * 1000;
const resetCooldownMs = 2 * 60 * 1000;
const resetResponse = { message: "If an account uses this email, a reset link is on its way." };
const { sendMail, webLink } = require("../lib/mailer");
const { rateWindow } = require("../lib/mailRateLimit");
const allowResetRequest = rateWindow(30, 60_000);
const allowResetConfirm = rateWindow(30, 60_000);

router.post("/auth/password-reset/request", async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (!email || email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "Enter a valid email address" });
  }

  if (!allowResetRequest(req.ip)) return res.status(202).json(resetResponse);

  const token = randomBytes(32).toString("base64url");
  const user = await prisma.$transaction(async (tx) => {
    const [account] = await tx.$queryRaw`
      SELECT user_id AS id, full_name AS "fullName" FROM "user"
      WHERE email = ${email} AND account_status = 'ACTIVE' FOR UPDATE
    `;
    if (!account) return null;
    const now = new Date();
    const recent = await tx.passwordResetToken.findFirst({
      where: { userId: account.id, createdAt: { gt: new Date(now.getTime() - resetCooldownMs) } },
      select: { id: true },
    });
    if (recent) return null;
    await tx.passwordResetToken.updateMany({ where: { userId: account.id, usedAt: null }, data: { usedAt: now } });
    await tx.passwordResetToken.create({
      data: { userId: account.id, tokenHash: hashToken(token), createdAt: now, expiresAt: new Date(now.getTime() + resetLifetimeMs) },
    });
    return account;
  });

  logSecurity(req, res, {
    event_type: "PASSWORD_RESET_REQUESTED",
    action: "REQUEST_PASSWORD_RESET",
    actor_user_id: user?.id,
    status: user ? "SUCCESS" : "IGNORED",
    metadata: { email_fingerprint: emailFingerprint(email) },
  });
  res.status(202).json(resetResponse);
  if (user) await sendMail({
    to: email,
    kind: "PASSWORD_RESET",
    subject: "Reset your TraceLink password",
    text: `Hello ${user.fullName},\n\nUse this link within 30 minutes to choose a new password:\n${webLink(`/reset-password?token=${token}`)}\n\nIf you didn't ask for this, ignore this email.`,
  });
});

router.post("/auth/password-reset/confirm", async (req, res) => {
  const { token, newPassword } = req.body ?? {};
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token) ||
      typeof newPassword !== "string" || newPassword.length < 12 || newPassword.length > 128) {
    return res.status(400).json({ error: "Provide the reset link's token and a password of 12 to 128 characters" });
  }

  if (!allowResetConfirm(req.ip)) {
    return res.status(429).set("Retry-After", "60").json({ error: "Too many reset attempts. Try again in a minute." });
  }

  const passwordHash = await hashPassword(newPassword);
  const userId = await prisma.$transaction(async (tx) => {
    const now = new Date();
    const reset = await tx.passwordResetToken.findFirst({
      where: { tokenHash: hashToken(token), usedAt: null, expiresAt: { gt: now }, user: { accountStatus: "ACTIVE" } },
      select: { id: true, userId: true },
    });
    if (!reset) return null;
    // Login, password changes and reset issuance all lock the account first.
    const [account] = await tx.$queryRaw`
      SELECT account_status FROM "user" WHERE user_id = ${reset.userId} FOR UPDATE
    `;
    if (account?.account_status !== "ACTIVE") return null;
    const consumedAt = new Date();
    const { count } = await tx.passwordResetToken.updateMany({
      where: { id: reset.id, usedAt: null, expiresAt: { gt: consumedAt } },
      data: { usedAt: consumedAt },
    });
    if (!count) return null;
    await tx.user.update({ where: { id: reset.userId }, data: { passwordHash } });
    await tx.passwordResetToken.updateMany({ where: { userId: reset.userId, usedAt: null }, data: { usedAt: consumedAt } });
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

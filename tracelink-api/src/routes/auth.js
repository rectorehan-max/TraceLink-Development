// Author: Amiel Chavez
// Created date: 20261122
const { randomBytes, scrypt, timingSafeEqual } = require("node:crypto");
const { promisify } = require("node:util");
const express = require("express");
const prisma = require("../lib/prisma");
const { hashToken, readToken, requireAccount } = require("../lib/accountSession");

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
    return res.status(201).json({ account });
  } catch (error) {
    if (error.code !== "P2002") throw error;
    return res.status(409).json({ error: "An account already exists for this email" });
  }
});
// <---- Account Credentials END ---->

// <---- Account Sessions START ---->
router.post("/auth/login", async (req, res) => {
  const credentials = parseCredentials(req.body);
  if (!credentials) return res.status(401).json({ error: "Invalid email or password" });

  const user = await prisma.user.findUnique({
    where: { email: credentials.email },
    select: { ...accountFields, passwordHash: true },
  });
  const valid = await verifyPassword(credentials.password, user?.passwordHash);
  if (!valid || user?.accountStatus !== "ACTIVE") {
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
  if (!session) return res.status(401).json({ error: "Invalid email or password" });
  res.set("Cache-Control", "no-store");
  return res.json({ token, expiresAt });
});

router.get("/auth/me", requireAccount, (_req, res) => {
  return res.json({ account: res.locals.account });
});

router.post("/auth/logout", async (req, res) => {
  const token = readToken(req);
  if (!token) return res.status(401).json({ error: "Sign-in required" });

  await prisma.accountSession.deleteMany({ where: { tokenHash: hashToken(token) } });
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
  if (!changed) return res.status(409).json({ error: "Account credentials changed. Sign in again." });
  return res.sendStatus(204);
});
// <---- Account Profile and Password END ---->


module.exports = router;

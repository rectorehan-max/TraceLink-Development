// Author: Amiel Chavez
// Created date: 20261122
const { createHash, randomBytes, scrypt, timingSafeEqual } = require("node:crypto");
const { promisify } = require("node:util");
const express = require("express");
const prisma = require("../lib/prisma");

const router = express.Router();
const deriveKey = promisify(scrypt);
const sessionDurationMs = 24 * 60 * 60 * 1000;
const accountFields = { id: true, fullName: true, email: true, accountStatus: true };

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
const hashToken = (token) => createHash("sha256").update(token).digest("hex");

function readToken(req) {
  return /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(req.get("authorization") ?? "")?.[1];
}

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
  await prisma.accountSession.create({
    data: { userId: user.id, tokenHash: hashToken(token), expiresAt },
  });
  res.set("Cache-Control", "no-store");
  return res.json({ token, expiresAt });
});

router.get("/auth/me", async (req, res) => {
  const token = readToken(req);
  if (!token) return res.status(401).json({ error: "Sign-in required" });

  const session = await prisma.accountSession.findFirst({
    where: { tokenHash: hashToken(token), expiresAt: { gt: new Date() }, user: { accountStatus: "ACTIVE" } },
    select: { user: { select: accountFields } },
  });
  if (!session) return res.status(401).json({ error: "Sign-in required" });

  res.set("Cache-Control", "no-store");
  return res.json({ account: session.user });
});

router.post("/auth/logout", async (req, res) => {
  const token = readToken(req);
  if (!token) return res.status(401).json({ error: "Sign-in required" });

  await prisma.accountSession.deleteMany({ where: { tokenHash: hashToken(token) } });
  return res.sendStatus(204);
});
// <---- Account Sessions END ---->

module.exports = router;

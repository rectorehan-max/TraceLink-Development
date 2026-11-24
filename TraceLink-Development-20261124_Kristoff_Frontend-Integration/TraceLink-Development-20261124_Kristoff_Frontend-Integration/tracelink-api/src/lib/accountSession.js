// Author: Amiel Chavez
// Created date: 20261122
const { createHash } = require("node:crypto");
const prisma = require("./prisma");

// <---- Account Session Authentication START ---->
const hashToken = (token) => createHash("sha256").update(token).digest("hex");

function readToken(req) {
  return /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(req.get("authorization") ?? "")?.[1];
}

async function requireAccount(req, res, next) {
  const token = readToken(req);
  if (!token) return res.status(401).json({ error: "Sign-in required" });

  const session = await prisma.accountSession.findFirst({
    where: { tokenHash: hashToken(token), expiresAt: { gt: new Date() }, user: { accountStatus: "ACTIVE" } },
    select: { user: { select: { id: true, fullName: true, email: true, accountStatus: true, internalRole: true } } },
  });
  if (!session) return res.status(401).json({ error: "Sign-in required" });

  res.set("Cache-Control", "no-store");
  res.locals.account = session.user;
  return next();
}
// <---- Account Session Authentication END ---->

async function requireSupport(_req, res, next) {
  const support = await prisma.user.findFirst({
    where: { id: res.locals.account.id, internalRole: "SUPPORT", accountStatus: "ACTIVE" },
    select: { id: true },
  });
  if (!support) return res.status(403).json({ error: "Internal support access required" });
  return next();
}

module.exports = { hashToken, readToken, requireAccount, requireSupport };

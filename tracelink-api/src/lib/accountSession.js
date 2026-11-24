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

// <---- Internal Role Authorization START ---->
// Modified by: Amiel Chavez
// Modified date: 20261124
function requireInternalRole(...roles) {
  return (_req, res, next) => {
    const account = res.locals.account;
    if (!account) return res.status(401).json({ error: "Sign-in required" });
    if (!roles.includes(account.internalRole)) {
      const message = roles.length === 1 && roles[0] === "SUPPORT"
        ? "Internal support access required"
        : "Internal role access required";
      return res.status(403).json({ error: message });
    }
    return next();
  };
}

const requireSupport = requireInternalRole("SUPPORT");
// <---- Internal Role Authorization END ---->

module.exports = { hashToken, readToken, requireAccount, requireInternalRole, requireSupport };

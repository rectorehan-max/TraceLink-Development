const prisma = require("./prisma");

// Placeholder until real authentication exists (UC-01 Manage Account).
// Every batch and scan job needs a user per the ERD, so until login is built
// we attribute everything to one local development user.
const DEV_EMAIL = "dev@tracelink.local";

let cachedId = null;

async function getCurrentUserId() {
  if (cachedId) return cachedId;
  const user = await prisma.user.upsert({
    where: { email: DEV_EMAIL },
    update: {},
    create: {
      fullName: "Development User",
      email: DEV_EMAIL,
      passwordHash: "!placeholder-no-login", // not a real hash; login is not implemented
    },
  });
  cachedId = user.id;
  return cachedId;
}

module.exports = { getCurrentUserId };

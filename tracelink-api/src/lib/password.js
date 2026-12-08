const { randomBytes, scrypt, timingSafeEqual } = require("node:crypto");
const deriveKey = require("node:util").promisify(scrypt);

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

module.exports = { hashPassword, verifyPassword };

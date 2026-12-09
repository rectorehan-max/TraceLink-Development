// Created date: 20261208
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { randomUUID } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");

const live = process.env.TRACELINK_LIVE_TEST === "1";
const dbUrl = new URL(process.env.DATABASE_URL);
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(dbUrl.hostname), "Use a disposable local database.");
process.env.LOG_TO_MONGODB = "false";
process.env.NODE_ENV = "test";
if (live) {
  const env = require("dotenv").parse(readFileSync(".env"));
  assert.ok(env.RESEND_API_KEY && env.TRACELINK_TEST_RECIPIENT, "Complete the live-test settings in .env.");
  process.env.RESEND_API_KEY = env.RESEND_API_KEY;
  process.env.MAIL_FROM = env.MAIL_FROM;
  process.env.WEB_APP_URL = env.WEB_APP_URL;
  process.env.TRACELINK_TEST_RECIPIENT = env.TRACELINK_TEST_RECIPIENT;
} else {
  process.env.RESEND_API_KEY = "fake-test-key";
  process.env.MAIL_FROM = "TraceLink <test@example.test>";
  process.env.WEB_APP_URL = "http://localhost:5175";
}
process.env.MAIL_PROVIDER = "resend";

const deliveries = [];
let providerStatus = 200;
let simulateTimeout = false;
const fetchOriginal = global.fetch;
global.fetch = async (url, options) => {
  if (url !== "https://api.resend.com/emails") return fetchOriginal(url, options);
  const body = JSON.parse(options.body);
  assert.ok(options.signal);
  if (simulateTimeout) {
    return new Promise((_resolve, reject) => {
      options.signal.addEventListener("abort", () => reject(options.signal.reason), { once: true });
    });
  }
  const response = live
    ? await fetchOriginal(url, options)
    : Response.json(providerStatus === 200 ? { id: "simulated-id" } : { message: "sensitive provider detail" }, { status: providerStatus });
  deliveries.push({ status: response.status, acceptedId: Boolean((await response.clone().json()).id), text: live ? undefined : body.text });
  return response;
};

const express = require("express");
const prisma = require("../src/lib/prisma");
const { hashToken } = require("../src/lib/accountSession");
const { requestContext } = require("../src/lib/requestContext");
const logger = require("../src/lib/logger");
const mailEvents = [];
logger.logEvent = (_collection, event) => mailEvents.push(event);
const { sendMail } = require("../src/lib/mailer");

test(live ? "two live transactional messages accepted by Resend" : "simulated Resend with real auth and workspace routes", async (t) => {
  const app = express();
  app.use(express.json(), requestContext);
  app.use("/api", require("../src/routes/auth"), require("../src/routes/workspaces"));
  app.use((_error, _req, res, _next) => res.sendStatus(500));
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  });
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}/api`;
  async function call(path, body, status, session, method = body === undefined ? "GET" : "POST") {
    const response = await fetch(base + path, {
      method,
      headers: { "Content-Type": "application/json", ...(session && { Authorization: `Bearer ${session}` }) },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, status, path);
    return status === 204 ? undefined : response.json();
  }

  const password = "TraceLink temporary test password";
  const newPassword = "TraceLink replacement test password";
  const ownerEmail = `owner-${randomUUID()}@example.test`;
  const target = live ? process.env.TRACELINK_TEST_RECIPIENT.trim().toLowerCase() : `member-${randomUUID()}@example.test`;
  await call("/auth/register", { email: ownerEmail, fullName: "Email integration test owner", password }, 201);
  const ownerSession = (await call("/auth/login", { email: ownerEmail, password }, 200)).token;
  const { account } = await call("/auth/register", { email: target, fullName: "Email integration test recipient", password }, 201);
  const session = (await call("/auth/login", { email: target, password }, 200)).token;
  const { workspace } = await call("/workspaces", { name: "TraceLink Email Integration Test" }, 201, ownerSession);
  const invitePath = `/workspaces/${workspace.id}/invitations`;

  const resetPath = "/auth/password-reset/request";
  const confirmPath = "/auth/password-reset/confirm";
  const unknown = await call(resetPath, { email: `unknown-${randomUUID()}@example.test` }, 202);
  const results = await Promise.all([call(resetPath, { email: target }, 202), call(resetPath, { email: target }, 202)]);
  for (const result of results) assert.deepEqual(result, unknown);
  const invitation = await call(invitePath, { email: target }, 201, ownerSession);
  assert.equal(invitation.emailed, true, `Invitation provider status: ${deliveries.at(-1)?.status || "network failure"}`);
  await call(invitePath, { inviteeId: account.id }, 400, ownerSession);
  await call(invitePath, { email: target }, 409, ownerSession);
  for (let i = 0; deliveries.length < 2 && i < 100; i++) await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(deliveries.length, 2);
  assert.ok(deliveries.every(({ status, acceptedId }) => status === 200 && acceptedId),
    `Provider HTTP statuses: ${deliveries.map(({ status }) => status).join(", ")}`);
  if (live) return;

  const resetText = deliveries.find(({ text }) => text.includes("/reset-password?")).text;
  const resetToken = /token=([A-Za-z0-9_-]{43})/.exec(resetText)[1];
  const reset = await prisma.passwordResetToken.findUniqueOrThrow({ where: { tokenHash: hashToken(resetToken) } });
  assert.equal(reset.expiresAt - reset.createdAt, 30 * 60_000);
  const expiredToken = randomUUID().replaceAll("-", "").padEnd(43, "A");
  await prisma.passwordResetToken.create({ data: { userId: account.id, tokenHash: hashToken(expiredToken), expiresAt: new Date(0) } });
  await call(confirmPath, { token: expiredToken, newPassword }, 400);
  const confirm = () => fetch(base + confirmPath, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: resetToken, newPassword }),
  }).then((response) => response.status);
  assert.deepEqual((await Promise.all([confirm(), confirm()])).sort(), [204, 400]);
  await call("/auth/me", undefined, 401, session);
  await call("/auth/login", { email: target, password }, 401);
  const renewed = (await call("/auth/login", { email: target, password: newPassword }, 200)).token;
  const acceptPath = "/workspace-invitations/accept";
  await call(acceptPath, { token: invitation.token }, 404, ownerSession);
  const accepts = await Promise.all([1, 2].map(() => fetch(base + acceptPath, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${renewed}` },
    body: JSON.stringify({ token: invitation.token }),
  })));
  assert.deepEqual(accepts.map(({ status }) => status).sort(), [201, 404]);
  const storedInvite = await prisma.workspaceInvite.findUniqueOrThrow({ where: { tokenHash: hashToken(invitation.token) } });
  assert.equal(storedInvite.inviteeId, account.id);
  assert.ok(storedInvite.expiresAt - Date.now() > 23 * 60 * 60_000);

  providerStatus = 403;
  const { workspace: second } = await call("/workspaces", { name: "Provider error test" }, 201, ownerSession);
  const failed = await call(`/workspaces/${second.id}/invitations`, { email: target }, 201, ownerSession);
  assert.equal(failed.emailed, false);
  const failedStored = await prisma.workspaceInvite.findUniqueOrThrow({ where: { tokenHash: hashToken(failed.token) } });
  assert.equal(failedStored.inviteeEmail, target);
  const oldExpiry = failedStored.expiresAt;
  await prisma.workspaceInvite.update({ where: { id: failedStored.id }, data: { expiresAt: new Date(0) } });
  const expired = await call(acceptPath, { token: failed.token }, 404, renewed);
  await prisma.workspaceInvite.update({ where: { id: failedStored.id }, data: { expiresAt: oldExpiry } });
  await prisma.user.update({ where: { id: account.id }, data: { email: "different-" + target } });
  const wrongEmail = await call(acceptPath, { token: failed.token }, 404, renewed);
  assert.deepEqual(wrongEmail, expired);
  await prisma.user.update({ where: { id: account.id }, data: { email: target } });
  await call(acceptPath, { token: failed.token }, 201, renewed);
  assert.equal(await sendMail({ to: "invalid,<test@example.test>", subject: "Test", text: "Test", kind: "PASSWORD_RESET" }), false);
  assert.equal(await sendMail({ to: target, subject: "Test", text: "Test", kind: "UNRECOGNIZED_TEST_KIND" }), false);
  const { workspace: third } = await call("/workspaces", { name: "Revocation test" }, 201, ownerSession);
  const thirdPath = `/workspaces/${third.id}`;
  const revoked = await call(thirdPath + "/invitations", { email: target }, 201, ownerSession);
  await call(thirdPath + "/invitations/" + revoked.invitation.id, undefined, 204, ownerSession, "DELETE");
  assert.deepEqual(await call(acceptPath, { token: revoked.token }, 404, renewed), expired);
  const pending = await call(thirdPath + "/invitations", { email: target }, 201, ownerSession);
  await call(thirdPath + "/archive", {}, 200, ownerSession);
  await call(thirdPath + "/invitations", { email: target }, 409, ownerSession);
  assert.deepEqual(await call(acceptPath, { token: pending.token }, 404, renewed), expired);
  assert.equal(await prisma.workspaceMember.count({ where: { workspaceId: third.id, userId: account.id } }), 0);
  assert.equal(deliveries.length, 5);
  for (let i = 0; i < 23; i++) await call(acceptPath, { token: invitation.token }, 404, renewed);
  await call(acceptPath, { token: invitation.token }, 429, renewed);

  simulateTimeout = true;
  assert.equal(await sendMail({ to: target, subject: "Test", text: "Test", kind: "PASSWORD_RESET" }), false);
  assert.equal(mailEvents.at(-1).metadata.reason, "TIMEOUT");
  const logged = JSON.stringify(mailEvents);
  for (const secret of [target, resetToken, invitation.token, "fake-test-key", "sensitive provider detail"]) {
    assert.equal(logged.includes(secret), false);
  }
});

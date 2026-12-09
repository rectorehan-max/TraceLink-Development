const assert = require("node:assert/strict");
const { once } = require("node:events");
const { randomUUID } = require("node:crypto");
const { test } = require("node:test");

const url = new URL(process.env.DATABASE_URL);
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(url.hostname));
assert.match(url.pathname, /^\/tracelink_d02_test(?:_[a-z0-9]+)?$/);
process.env.NODE_ENV = "test";
process.env.LOG_TO_MONGODB = "false";
process.env.MAIL_PROVIDER = "resend";
process.env.RESEND_API_KEY = "fake-test-key";
process.env.MAIL_FROM = "TraceLink <test@example.test>";
process.env.WEB_APP_URL = "http://localhost:5175";

const express = require("express");
const prisma = require("../src/lib/prisma");
const { hashToken } = require("../src/lib/accountSession");
const logger = require("../src/lib/logger");
const queue = [];
require.cache[require.resolve("../src/queue/queue")] = {
  exports: { scanQueue: { addBulk: async (tasks) => queue.push(...tasks) } },
};
const events = [];
logger.logSecurity = (_req, _res, event) => events.push(event);
const mail = [];
const fetchOriginal = global.fetch;
global.fetch = (url, options) => {
  if (url !== "https://api.resend.com/emails") return fetchOriginal(url, options);
  mail.push(JSON.parse(options.body));
  return Promise.resolve(Response.json({ id: "stub" }));
};

test("account lifecycle against disposable PostgreSQL", async (t) => {
  const app = express();
  app.use(express.json());
  app.use("/api", require("../src/routes/auth"), require("../src/routes/admin"), require("../src/routes/workspaces"), require("../src/routes/scan"));
  app.use((err, _req, res, _next) => {
    console.error(err);
    res.sendStatus(500);
  });
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  });
  await once(server, "listening");

  async function call(method, path, actor, body) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method, headers: { "Content-Type": "application/json", ...(actor && { Authorization: `Bearer ${actor.token}` }) },
      body: JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : undefined };
  }
  async function expect(status, method, path, actor, body) {
    const result = await call(method, path, actor, body);
    assert.equal(result.status, status, `${method} ${path}: ${JSON.stringify(result.body)}`);
    return result.body;
  }
  const password = "TraceLink sample password";
  const archive = "/auth/me/archive";
  async function register(role = "USER") {
    const email = `test-${randomUUID()}@example.test`;
    const { account } = await expect(201, "POST", "/auth/register", null, { email, fullName: "Test user", password });
    if (role !== "USER") await prisma.user.update({ where: { id: account.id }, data: { internalRole: role } });
    const { token } = await expect(200, "POST", "/auth/login", null, { email, password });
    return { id: account.id, email, token };
  }
  const admin = await register("ADMIN");
  const user = await register();
  const member = await register();

  assert.equal((await expect(409, "POST", archive, admin, { password })).code, "LAST_ACTIVE_ADMIN");
  await expect(401, "POST", archive, user, { password: "not the account password" });
  const { workspace } = await expect(201, "POST", "/workspaces", user, { name: "Team" });
  const workspacePath = `/workspaces/${workspace.id}`;
  await prisma.workspaceMember.create({ data: { workspaceId: workspace.id, userId: member.id, role: "MEMBER" } });
  assert.equal((await expect(409, "POST", archive, user, { password })).code, "TRANSFER_OWNERSHIP_REQUIRED");
  await expect(400, "POST", workspacePath + "/transfer", user, { userId: member.id });
  await expect(200, "POST", workspacePath + "/transfer", user, { userId: member.id, password });
  assert.equal(await prisma.workspaceMember.count({ where: { workspaceId: workspace.id, role: "OWNER", userId: member.id } }), 1);

  const batch = await prisma.urlBatch.create({ data: {
    uploadedByUserId: user.id, workspaceId: workspace.id, batchName: "Shared batch",
    sourceFilename: "test.csv", sourceFileType: "csv",
  } });
  const job = await prisma.scanJob.create({ data: { urlBatchId: batch.id, initiatedByUserId: user.id, totalUrls: 1 } });
  assert.equal((await expect(409, "POST", archive, user, { password })).code, "ACTIVE_SCAN");
  await prisma.scanJob.update({ where: { id: job.id }, data: { scanStatus: "COMPLETED" } });
  const targetUrl = await prisma.url.create({ data: {
    urlBatchId: batch.id, sourceRowNumber: 1, originalUrl: "https://example.test", inputStatus: "VALID",
  } });
  const scanResult = await prisma.scanResult.create({
    data: { scanJobId: job.id, urlId: targetUrl.id, checkedAt: new Date() },
  });
  await expect(200, "PUT", workspacePath + `/results/${scanResult.id}/assignment`, member, { assigneeId: user.id });
  const ticket = await prisma.supportTicket.create({ data: {
    requesterId: member.id, assigneeId: user.id, subject: "Lifecycle ticket", description: "Test fixture",
  } });
  assert.equal((await expect(409, "POST", archive, user, { password })).code, "ACTIVE_SUPPORT_ASSIGNMENT");
  await prisma.supportTicket.update({ where: { id: ticket.id }, data: { status: "RESOLVED" } });

  const other = await expect(200, "POST", "/auth/login", null, { email: user.email, password });
  await expect(202, "POST", "/auth/password-reset/request", null, { email: user.email });
  const resetToken = /token=([\w-]+)/.exec(mail.at(-1).text)[1];
  await expect(204, "POST", archive, user, { password });
  const released = await prisma.reviewAssignment.findFirstOrThrow({ where: { assigneeId: user.id } });
  assert.equal(released.status, "CANCELLED");
  assert.equal(released.cancellationReason, "ASSIGNEE_INELIGIBLE");
  assert.ok(await prisma.scanResult.findUnique({ where: { id: scanResult.id } }));
  await expect(401, "GET", "/auth/me", other);
  await expect(401, "POST", "/auth/login", null, { email: user.email, password });
  const userPath = `/admin/users/${user.id}`;
  await expect(403, "PATCH", userPath, member, { accountStatus: "ACTIVE", password });
  await expect(401, "PATCH", userPath, admin, { accountStatus: "ACTIVE", password: "not the admin password" });
  await expect(200, "PATCH", userPath, admin, { accountStatus: "ACTIVE", password });
  assert.ok((await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(resetToken) } })).usedAt);
  await expect(400, "POST", "/auth/password-reset/confirm", null, { token: resetToken, newPassword: "unused reset password" });
  const restored = await expect(200, "POST", "/auth/login", null, { email: user.email, password });
  const { workspace: solo } = await expect(201, "POST", "/workspaces", restored, { name: "Preserve solo" });
  const deletes = await Promise.all([restored, restored].map((actor) =>
    call("DELETE", "/auth/me", actor, { password, confirm: "DELETE" })));
  assert.deepEqual(deletes.map(({ status }) => status).sort(), [204, 401]);
  assert.equal(await prisma.accountSession.count({ where: { userId: user.id } }), 0);
  const closed = await prisma.user.findUnique({ where: { id: user.id } });
  assert.equal(closed.accountStatus, "DELETED");
  assert.match(closed.email, /@deleted\.invalid$/);
  assert.equal(closed.fullName, "Deleted account");
  assert.equal((await prisma.workspace.findUnique({ where: { id: solo.id } })).status, "ARCHIVED");
  assert.ok(await prisma.urlBatch.findUnique({ where: { id: batch.id } }));
  assert.ok(await prisma.scanJob.findUnique({ where: { id: job.id } }));
  await expect(409, "PATCH", userPath, admin, { accountStatus: "ACTIVE", password });
  assert.deepEqual(mail.filter(({ subject }) => subject.startsWith("Your TraceLink account")).map(({ subject }) => subject),
    ["Your TraceLink account was archived", "Your TraceLink account was restored", "Your TraceLink account was closed"]);
  assert.equal(events.filter(({ event_type }) => event_type === "ACCOUNT_DELETED").length, 1);

  const scanner = await register();
  const personalBatch = await prisma.urlBatch.create({ data: {
    uploadedByUserId: scanner.id, batchName: "Race fixture", sourceFilename: "test.csv", sourceFileType: "csv",
    urls: { create: {
      sourceRowNumber: 1, originalUrl: "https://example.test", normalizedUrl: "https://example.test",
      inputStatus: "VALID", isProcessable: true,
    } },
  } });
  const [submission, scannerClosure] = await Promise.all([
    call("POST", `/batches/${personalBatch.id}/scan`, scanner),
    call("POST", archive, scanner, { password }),
  ]);
  if (submission.status === 202) {
    assert.equal(scannerClosure.body.code, "ACTIVE_SCAN");
    assert.equal(queue.length, 1);
  } else {
    assert.ok([401, 404].includes(submission.status));
    assert.equal(scannerClosure.status, 204);
    assert.equal(await prisma.scanJob.count({ where: { urlBatchId: personalBatch.id } }), 0);
  }

  const owner = await register();
  const successor = await register();
  const { workspace: raceWorkspace } = await expect(201, "POST", "/workspaces", owner, { name: "Transfer race" });
  const racePath = `/workspaces/${raceWorkspace.id}`;
  await prisma.workspaceMember.create({ data: { workspaceId: raceWorkspace.id, userId: successor.id, role: "MEMBER" } });
  const [transfer, candidateArchive] = await Promise.all([
    call("POST", racePath + "/transfer", owner, { userId: successor.id, password }),
    call("POST", archive, successor, { password }),
  ]);
  assert.ok((transfer.status === 200 && candidateArchive.status === 409) ||
    (transfer.status === 404 && candidateArchive.status === 204), JSON.stringify({ transfer, candidateArchive }));
  assert.equal(await prisma.workspaceMember.count({
    where: { workspaceId: raceWorkspace.id, role: "OWNER", user: { accountStatus: "ACTIVE" } },
  }), 1);

  const secondAdmin = await register("ADMIN");
  const race = await Promise.all([admin, secondAdmin].map((actor) => call("POST", archive, actor, { password })));
  assert.deepEqual(race.map(({ status }) => status).sort(), [204, 409]);
  assert.equal(race.find(({ status }) => status === 409).body.code, "LAST_ACTIVE_ADMIN");
  assert.equal(await prisma.user.count({ where: { internalRole: "ADMIN", accountStatus: "ACTIVE" } }), 1);
});

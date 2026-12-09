const assert = require("node:assert/strict");
const { once } = require("node:events");
const { randomBytes, randomUUID } = require("node:crypto");
const { test } = require("node:test");
const express = require("express");

const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, "127.0.0.1");
assert.match(db.pathname, /^\/tracelink_d08_test(?:_[a-z0-9]+)?$/);
process.env.LOG_TO_MONGODB = "false";
process.env.NODE_ENV = "test";
const prisma = require("../src/lib/prisma");
const { hashToken } = require("../src/lib/accountSession");
const { hashPassword } = require("../src/lib/password");
const { blockedReason } = require("../src/lib/urlGuard");

require.cache[require.resolve("../src/queue/queue")] = { exports: {} };

test("D-08 backend with disposable PostgreSQL", async (t) => {
  const app = express();
  app.use(express.json());
  for (const name of ["scan", "workspaces", "support"]) {
    app.use("/api", require(`../src/routes/${name}`));
  }
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  });
  await once(server, "listening");
  const password = "D08 disposable test password";
  const passwordHash = await hashPassword(password);

  async function account(internalRole = "USER") {
    const token = randomBytes(32).toString("base64url");
    const user = await prisma.user.create({ data: {
      email: `${randomUUID()}@example.test`, fullName: "D08 fixture", internalRole, passwordHash,
      sessions: { create: { tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 3600000) } },
    } });
    return { id: user.id, token };
  }

  const [owner, member, outsider, support, admin, operator] = await Promise.all(
    ["USER", "USER", "USER", "SUPPORT", "ADMIN", "OPERATOR"].map(account),
  );

  async function call(method, path, actor, data) {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method,
      headers: { Authorization: `Bearer ${actor.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return { status: res.status, body: res.status === 204 ? null : await res.json() };
  }

  async function expect(status, ...request) {
    const result = await call(...request);
    assert.equal(result.status, status, JSON.stringify(result));
    return result.body;
  }

  const { workspace } = await expect(201, "POST", "/workspaces", owner, { name: "D08 fixture" });
  const ws = `/workspaces/${workspace.id}`;
  await prisma.workspaceMember.createMany({ data: [
    { workspaceId: workspace.id, userId: member.id, role: "MEMBER" },
    { workspaceId: workspace.id, userId: support.id, role: "MEMBER" },
  ] });

  await t.test("restore compares the archive epoch and reauthorizes the owner", async () => {
    const { workspace: archived } = await expect(200, "POST", ws + "/archive", owner);
    assert.equal(archived.capabilities.restore, true);
    const input = { password, expectedArchivedAt: archived.archivedAt };
    await expect(403, "POST", ws + "/restore", member, input);
    await expect(403, "POST", ws + "/restore", support, input);
    await expect(400, "POST", ws + "/restore", owner, { password });
    await expect(401, "POST", ws + "/restore", owner, { ...input, password: "incorrect password" });
    await expect(409, "POST", ws + "/restore", owner, { ...input, expectedArchivedAt: "2026-01-01T00:00:00.000Z" });
    await expect(409, "POST", ws + "/transfer", owner, { password, userId: member.id });
    await expect(409, "DELETE", ws + "/invitations/1", owner);
    await expect(409, "PATCH", ws, owner, { name: "archived edit" });
    const duplicate = await Promise.all([call("POST", ws + "/restore", owner, input), call("POST", ws + "/restore", owner, input)]);
    assert.deepEqual(duplicate.map(({ status }) => status).sort(), [200, 409]);
    assert.equal(duplicate.find(({ status }) => status === 200).body.workspace.archivedAt, null);
  });

  await t.test("analytics includes checked errors and excludes unselected and pending rows", async () => {
    const batch = await prisma.urlBatch.create({ data: {
      workspaceId: workspace.id, uploadedByUserId: owner.id, batchName: "analytics",
      sourceFileType: "CSV", sourceFilename: "fixture.csv", totalRows: 5, validCount: 4, invalidCount: 1,
    } });
    const urls = await Promise.all(["VALID", "VALID", "VALID", "VALID", "INVALID"].map((inputStatus, i) =>
      prisma.url.create({ data: {
        urlBatchId: batch.id, sourceRowNumber: i + 1, originalUrl: `https://example.test/${i}`,
        inputStatus, isProcessable: inputStatus === "VALID",
      } })));
    const job = await prisma.scanJob.create({ data: {
      urlBatchId: batch.id, initiatedByUserId: owner.id, totalUrls: 3,
      selectedUrlIds: urls.slice(0, 3).map(({ id }) => id), scanStatus: "PROCESSING",
    } });
    const result = await prisma.scanResult.create({ data: {
      scanJobId: job.id, urlId: urls[0].id, technicalStatus: "HTTP_ERROR",
      failureType: "HTTP_ERROR", checkedAt: new Date(),
    } });
    await prisma.manualReview.create({ data: {
      scanResultId: result.id, reviewerId: owner.id, decision: "OVERRIDDEN", overrideStatus: "OPERATIONAL", reason: "fixture",
    } });
    const path = `/jobs/${job.id}/analytics`;
    await expect(404, "GET", path, outsider);
    await expect(403, "GET", path, support);
    const data = await expect(200, "GET", path, member);
    assert.deepEqual(data.coverage, {
      uploadedRows: 5, eligibleRows: 4, selectedRows: 3, checkedRows: 1, analyzedRows: 0, evaluationCompletedRows: 0,
    });
    assert.deepEqual(data.originalStatuses, { HTTP_ERROR: 1 });
    assert.deepEqual(data.effectiveStatuses, { OPERATIONAL: 1 });
    assert.deepEqual(data.originalFailureTypes, { HTTP_ERROR: 1 });
    assert.deepEqual(data.evaluations, { "EVALUATION:NONE": 1 });
  });

  await t.test("support submission, queue and receiving-role resolution preserve escalation", async () => {
    const input = { subject: "Fixture", description: "Verification evidence", workspaceId: workspace.id };
    await expect(400, "POST", "/support/tickets", outsider, input);
    const { ticket } = await expect(201, "POST", "/support/tickets", member, input);
    await expect(404, "GET", `/support/tickets/${ticket.id}`, outsider);
    await expect(403, "GET", "/support/queue", member);
    const { tickets } = await expect(200, "GET", "/support/queue?limit=1", support);
    assert.equal(tickets[0].id, ticket.id);
    const path = `/support/queue/${ticket.id}`;
    await expect(200, "PATCH", path + "/assignment", support, { assigneeId: support.id });
    const attempts = await Promise.all(["ADMIN", "OPERATOR"].map((toRole) =>
      call("PATCH", path + "/escalation", support, { toRole, note: "fixture evidence" })));
    assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 409]);
    const toAdmin = attempts.find(({ status }) => status === 200).body.ticket.escalatedToRole === "ADMIN";
    const target = `/support/escalations/${ticket.id}/resolution`;
    const resolution = { resolution: "Completed fixture resolution" };
    await expect(409, "PATCH", path + "/resolution", support, resolution);
    await expect(404, "PATCH", target, toAdmin ? operator : admin, resolution);
    await expect(200, "PATCH", target, toAdmin ? admin : operator, resolution);
    await expect(409, "PATCH", target, toAdmin ? admin : operator, resolution);
  });
  await t.test("Operator can report own incident and hand an assigned incident to Admin", async () => {
    const resolution = { resolution: "Fixed service incident" };
    const handoff = { toRole: "ADMIN", note: "Requires system administrator authority" };
    const submit = (actor) => expect(201, "POST", "/support/tickets", actor, {
      subject: "Service incident", description: "Fixture evidence", issueType: "SCAN_PROBLEM",
    });
    const { ticket: own } = await submit(operator);
    const { ticket } = await submit(member);
    const receive = "/support/escalations/" + ticket.id;
    const queue = "/support/queue/" + ticket.id;
    await expect(403, "GET", "/support/queue", operator);
    await expect(200, "GET", "/support/tickets/" + own.id, operator);
    await expect(404, "GET", "/support/tickets/" + ticket.id, operator);
    await expect(404, "PATCH", receive + "/escalation", operator, handoff);
    await expect(200, "PATCH", "/support/queue/" + own.id + "/escalation", support,
      { toRole: "OPERATOR", note: "Own ticket" });
    await expect(403, "PATCH", "/support/escalations/" + own.id + "/escalation", operator, handoff);

    await expect(200, "PATCH", queue + "/escalation", support, { toRole: "OPERATOR", note: "First hop" });
    await expect(400, "PATCH", receive + "/escalation", operator, { toRole: "ADMIN", note: " " });
    await expect(400, "PATCH", receive + "/escalation", operator, { toRole: "OPERATOR", note: "Loop" });
    await expect(403, "PATCH", receive + "/escalation", admin, handoff);
    const attempts = await Promise.all([1, 2].map(() => call("PATCH", receive + "/escalation", operator, handoff)));
    assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 404]);
    const handed = attempts.find(({ status }) => status === 200).body.ticket;
    assert.equal(handed.escalationNote, "First hop");
    assert.equal(handed.escalatedById, support.id);
    assert.equal(handed.operatorHandoffById, operator.id);
    assert.equal(handed.operatorHandoffNote, handoff.note);
    const queueIds = async (actor) => (await expect(200, "GET", "/support/escalations", actor)).tickets.map(({ id }) => id);
    assert.ok((await queueIds(admin)).includes(ticket.id));
    assert.ok(!(await queueIds(operator)).includes(ticket.id));
    await expect(409, "PATCH", queue + "/resolution", support, resolution);
    await expect(404, "PATCH", receive + "/resolution", operator, resolution);
    await expect(200, "PATCH", receive + "/resolution", admin, resolution);

    const { ticket: contested } = await submit(member);
    await expect(200, "PATCH", "/support/queue/" + contested.id + "/escalation", support,
      { toRole: "OPERATOR", note: "Racing handoff and resolution" });
    const contest = "/support/escalations/" + contested.id;
    const race = await Promise.all([
      call("PATCH", contest + "/escalation", operator, handoff),
      call("PATCH", contest + "/resolution", operator, resolution),
    ]);
    assert.equal(race.filter(({ status }) => status === 200).length, 1);
    assert.equal(race[1].status === 200 ? race[0].status : race[1].status, race[1].status === 200 ? 409 : 404);
  });

});

test("URL security retains protocol checks when development opts into private URLs", async () => {
  const previous = process.env.ALLOW_PRIVATE_URLS;
  const mode = process.env.NODE_ENV;
  try {
    process.env.ALLOW_PRIVATE_URLS = "true";
    assert.ok(await blockedReason("file:///fixture"));
    assert.ok(await blockedReason("http://user:pass@localhost"));
    assert.equal(await blockedReason("http://localhost"), null);
    process.env.NODE_ENV = "production";
    assert.ok(await blockedReason("http://localhost"));
  } finally {
    if (previous === undefined) delete process.env.ALLOW_PRIVATE_URLS;
    else process.env.ALLOW_PRIVATE_URLS = previous;
    process.env.NODE_ENV = mode;
  }
});

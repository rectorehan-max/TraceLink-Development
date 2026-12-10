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
const { requestContext } = require("../src/lib/requestContext");
const prisma = require("../src/lib/prisma");
const { hashToken } = require("../src/lib/accountSession");
const { hashPassword } = require("../src/lib/password");
const { blockedReason } = require("../src/lib/urlGuard");

const logger = require("../src/lib/logger");
const originalLogSecurity = logger.logSecurity;
const ticketEvents = [];
logger.logSecurity = (req, res, event) => {
  if (["TICKET_ESCALATED", "ESCALATION_RESOLVED"].includes(event.event_type)) {
    ticketEvents.push({ ...event, correlationId: res.locals.correlationId });
  }
  return originalLogSecurity(req, res, event);
};

require.cache[require.resolve("../src/queue/queue")] = { exports: {} };

test("D-08 backend with disposable PostgreSQL", async (t) => {
  const app = express();
  app.use(requestContext);
  app.use(express.json());
  for (const name of ["scan", "workspaces", "support", "admin"]) {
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

  const [owner, member, outsider, support, admin, operator, secondOperator] = await Promise.all(
    ["USER", "USER", "USER", "SUPPORT", "ADMIN", "OPERATOR", "OPERATOR"].map(account),
  );

  async function call(method, path, actor, data, headers) {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method,
      headers: { Authorization: `Bearer ${actor.token}`, "Content-Type": "application/json", ...headers },
      body: JSON.stringify(data),
    });
    return { status: res.status, correlationId: res.headers.get("x-request-id"), body: res.status === 204 ? null : await res.json() };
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

  const ticketsPath = "/support/tickets";
  const directPath = ticketsPath + "/direct-escalation";
  const incident = { subject: "Worker incident", description: "Fixture evidence", issueType: "TECHNICAL_INCIDENT",
    note: "Requires System Administrator intervention" };
  const key = () => ({ "Idempotency-Key": randomUUID() });
  const resolution = { resolution: "Fixed fixture incident" };

  await t.test("Operator can submit and track an ordinary ticket that Support triages and resolves", async () => {
    const input = { subject: "Routine issue", description: "Fixture evidence", workspaceId: workspace.id };
    await expect(400, "POST", ticketsPath, outsider, input);
    const { ticket } = await expect(201, "POST", ticketsPath, operator, {
      ...input, workspaceId: null, toRole: "ADMIN", note: "Ordinary submissions ignore routing fields",
    });
    assert.equal(ticket.requesterId, operator.id);
    assert.equal(ticket.escalatedToRole, null);
    assert.ok((await expect(200, "GET", ticketsPath, operator)).tickets.some(({ id }) => id === ticket.id));
    await expect(404, "GET", ticketsPath + "/" + ticket.id, secondOperator);
    await expect(403, "GET", "/support/queue", operator);
    await expect(403, "GET", "/support/queue", admin);
    await expect(403, "GET", "/admin/users", operator);
    assert.equal((await expect(200, "GET", "/support/queue?limit=1", support)).tickets[0].id, ticket.id);
    const path = "/support/queue/" + ticket.id;
    await expect(403, "PATCH", path + "/assignment", operator, { assigneeId: support.id });
    await expect(404, "PATCH", path + "/assignment", support, { assigneeId: operator.id });
    await expect(200, "PATCH", path + "/assignment", support, { assigneeId: support.id });
    await expect(200, "PATCH", path + "/resolution", support, resolution);
    await expect(409, "PATCH", path + "/escalation", support, { toRole: "ADMIN", note: "Already resolved" });
    assert.equal((await expect(200, "GET", ticketsPath + "/" + ticket.id, operator)).ticket.status, "RESOLVED");
  });

  await t.test("Support can escalate unresolved tickets only to Admin and races commit one transition", async () => {
    const { ticket } = await expect(201, "POST", ticketsPath, member, {
      subject: "Support fixture", description: "Fixture evidence", workspaceId: workspace.id,
    });
    const path = "/support/queue/" + ticket.id;
    await expect(400, "PATCH", path + "/escalation", support, { toRole: "OPERATOR", note: "Legacy route" });
    await expect(400, "PATCH", path + "/escalation", support, { toRole: "ADMIN", note: " " });
    const payload = { toRole: "ADMIN", note: "Needs Admin access" };
    await expect(403, "PATCH", path + "/escalation", operator, payload);
    const attempts = await Promise.all([1, 2].map(() => call("PATCH", path + "/escalation", support, payload)));
    assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 409]);
    for (const { status, body, correlationId } of attempts) {
      if (status === 409) {
        assert.equal(body.code, "TICKET_ESCALATED");
        assert.equal(body.correlationId, correlationId);
      }
    }
    const updated = attempts.find(({ status }) => status === 200).body.ticket;
    assert.equal(updated.escalatedToRole, "ADMIN");
    assert.equal(updated.escalatedById, support.id);
    assert.equal(updated.escalationNote, payload.note);
    await expect(409, "PATCH", path + "/resolution", support, resolution);
    await expect(409, "PATCH", path + "/assignment", support, { assigneeId: support.id });
    const target = "/support/escalations/" + ticket.id;
    await expect(403, "PATCH", target + "/resolution", operator, resolution);
    await expect(403, "PATCH", target + "/resolution", support, resolution);
    const race = await Promise.all([1, 2].map(() => call("PATCH", target + "/resolution", admin, resolution)));
    assert.deepEqual(race.map(({ status }) => status).sort(), [200, 409]);
    assert.equal((await expect(200, "GET", ticketsPath + "/" + ticket.id, member)).ticket.status, "RESOLVED");
  });

  await t.test("Only a signed-in active Operator can create a scoped technical escalation with justification", async () => {
    await expect(401, "POST", directPath, { token: "invalid" }, incident, key());
    for (const actor of [admin, support, member]) {
      await expect(403, "POST", directPath, actor, incident, key());
    }
    const inactive = await account("OPERATOR");
    await prisma.user.update({ where: { id: inactive.id }, data: { accountStatus: "SUSPENDED" } });
    await expect(401, "POST", directPath, inactive, incident, key());
    const expired = await account("OPERATOR");
    await prisma.accountSession.updateMany({
      where: { tokenHash: hashToken(expired.token) }, data: { expiresAt: new Date(0) },
    });
    await expect(401, "POST", directPath, expired, incident, key());
    const revoked = await account("OPERATOR");
    await prisma.accountSession.deleteMany({ where: { tokenHash: hashToken(revoked.token) } });
    await expect(401, "POST", directPath, revoked, incident, key());
    for (const input of [
      { ...incident, note: " " }, { ...incident, note: "x".repeat(2001) },
      { ...incident, issueType: "ACCOUNT_ACCESS" }, { ...incident, issueType: "OTHER" },
      { ...incident, toRole: "OPERATOR" }, { ...incident, requesterId: member.id },
      { ...incident, ticketId: 1 }, { ...incident, workspaceId: workspace.id },
    ]) {
      await expect(400, "POST", directPath, operator, input, key());
    }
    await expect(400, "POST", directPath, operator, incident);
    await expect(400, "POST", directPath, operator, incident, { "Idempotency-Key": "invalid" });
  });

  await t.test("Direct submission is idempotent under concurrency and only Admin receives or resolves it", async () => {
    const headers = key();
    const attempts = await Promise.all([1, 2].map(() => call("POST", directPath, operator, incident, headers)));
    assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 201]);
    const created = attempts.find(({ status }) => status === 201);
    const { ticket } = created.body;
    assert.equal(attempts.find(({ status }) => status === 200).body.ticket.id, ticket.id);
    const events = ticketEvents.filter((event) => event.metadata.ticket_id === ticket.id);
    assert.equal(events.length, 1);
    assert.equal(events[0].action, "OPERATOR_DIRECT_ESCALATION");
    assert.equal(events[0].correlationId, created.correlationId);
    assert.equal(ticket.requesterId, operator.id);
    assert.equal(ticket.escalatedById, operator.id);
    assert.equal(ticket.escalatedToRole, "ADMIN");
    assert.equal(ticket.assigneeId, null);
    assert.equal(ticket.status, "OPEN");
    assert.equal(ticket.escalationNote, incident.note);
    assert.ok(ticket.escalatedAt);
    assert.equal(ticket.directRequestKey, undefined);
    const changed = await expect(409, "POST", directPath, operator, { ...incident, subject: "Changed" }, headers);
    assert.equal(changed.code, "IDEMPOTENCY_CONFLICT");
    const ownPath = ticketsPath + "/" + ticket.id;
    await expect(404, "GET", ownPath, secondOperator);
    await expect(404, "GET", ownPath, support);
    assert.ok((await expect(200, "GET", ticketsPath, operator)).tickets.some(({ id }) => id === ticket.id));
    assert.equal(await prisma.supportTicket.count({ where: { requesterId: operator.id, issueType: incident.issueType } }), 1);
    assert.ok(!(await expect(200, "GET", "/support/queue", support)).tickets.some(({ id }) => id === ticket.id));
    assert.ok((await expect(200, "GET", "/support/escalations", admin)).tickets.some(({ id }) => id === ticket.id));
    for (const actor of [operator, secondOperator, support, member]) {
      await expect(403, "GET", "/support/escalations", actor);
      await expect(403, "PATCH", "/support/escalations/" + ticket.id + "/resolution", actor, resolution);
    }
    const stale = await fetch(`http://127.0.0.1:${server.address().port}/api/support/escalations/${ticket.id}/escalation`, {
      method: "PATCH", headers: { Authorization: `Bearer ${operator.token}` },
    });
    assert.equal(stale.status, 404);
    const supportPath = "/support/queue/" + ticket.id;
    await expect(404, "PATCH", supportPath + "/assignment", support, { assigneeId: support.id });
    await expect(404, "PATCH", supportPath + "/escalation", support, { toRole: "ADMIN", note: "Fixture" });
    await expect(404, "PATCH", supportPath + "/resolution", support, resolution);
    await expect(200, "PATCH", "/support/escalations/" + ticket.id + "/resolution", admin, resolution);
    assert.equal((await expect(200, "GET", ownPath, operator)).ticket.resolution, resolution.resolution);
    assert.equal((await expect(200, "POST", directPath, operator, incident, headers)).ticket.status, "RESOLVED");
    assert.notEqual((await expect(201, "POST", directPath, secondOperator, incident, headers)).ticket.id, ticket.id);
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

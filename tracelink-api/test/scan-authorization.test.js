const assert = require("node:assert/strict");
const { once } = require("node:events");
const { randomBytes, randomUUID } = require("node:crypto");
const { test } = require("node:test");
const { setTimeout: delay } = require("node:timers/promises");

const database = new URL(process.env.DATABASE_URL);
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(database.hostname));
assert.match(database.pathname, /^\/tracelink_d03_test(?:_[a-z0-9]+)?$/);
process.env.NODE_ENV = "test";
process.env.LOG_TO_MONGODB = "false";
process.env.MAIL_PROVIDER = "disabled";

const prisma = require("../src/lib/prisma");
const { hashToken } = require("../src/lib/accountSession");
const { hashPassword } = require("../src/lib/password");
const { fingerprintOf } = require("../src/lib/scanCache");
const express = require("express");
const queued = [];
let queueError;
let afterEnqueue;
require.cache[require.resolve("../src/queue/queue")] = {
  exports: { hasScanWorker: async () => true, scanQueue: { addBulk: async (tasks) => {
    if (queueError) throw queueError;
    queued.push(...tasks);
    if (afterEnqueue) await afterEnqueue();
  } } },
};

test("D-03 Scan Authorization against disposable PostgreSQL", async (t) => {
  const app = express();
  app.use(express.json());
  for (const name of ["auth", "batches", "scan", "cache", "workspaces", "operations", "support", "admin"]) {
    app.use("/api", require(`../src/routes/${name}`));
  }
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
    const headers = actor ? { Authorization: `Bearer ${actor.token}` } : {};
    const isForm = body instanceof FormData;
    if (body && !isForm) headers["Content-Type"] = "application/json";
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method, headers, body: isForm || body === undefined ? body : JSON.stringify(body),
    });
    const data = response.headers.get("content-type")?.includes("application/json")
      ? await response.json() : Buffer.from(await response.arrayBuffer());
    return { status: response.status, data, headers: response.headers };
  }

  async function expect(status, method, path, actor, body) {
    const response = await call(method, path, actor, body);
    assert.equal(response.status, status, `${method} ${path} ${actor?.role}: ${JSON.stringify(response.data)}`);
    return response.data;
  }

  const password = "Local D03 sample password";
  const passwordHash = await hashPassword(password);
  async function account(role = "USER") {
    const token = randomBytes(32).toString("base64url");
    const user = await prisma.user.create({
      data: {
        email: `${randomUUID()}@example.test`, fullName: "Test Account", internalRole: role, passwordHash,
        sessions: { create: { tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 3600000) } },
      },
    });
    return { id: user.id, token, role };
  }

  const upload = (workspaceId, target = "example") => {
    const form = new FormData();
    form.set("file", new Blob([`url\nhttps://example.test/${target}\n`]), "batch.csv");
    if (workspaceId) form.set("workspaceId", workspaceId);
    return form;
  };
  const owner = await account();
  const manager = await account();
  const member = await account();
  const outsider = await account();
  const admin = await account("ADMIN");
  const operator = await account("OPERATOR");
  const support = await account("SUPPORT");
  const { workspace } = await expect(201, "POST", "/workspaces", owner, { name: "Authorization fixtures" });
  const ws = `/workspaces/${workspace.id}`;
  const cache = `/cache?workspaceId=${workspace.id}`;
  const addMember = (actor, role) => prisma.workspaceMember.create({ data: { workspaceId: workspace.id, userId: actor.id, role } });
  await addMember(manager, "ADMIN");
  await addMember(member, "MEMBER");
  for (const staff of [admin, operator, support]) await addMember(staff, "ADMIN");

  const personal = await expect(201, "POST", "/batches", member, upload());
  const team = await expect(201, "POST", "/batches", manager, upload(workspace.id));
  const personalScan = `/batches/${personal.batchId}/scan`;
  const teamScan = `/batches/${team.batchId}/scan`;
  const personalJob = await expect(202, "POST", personalScan, member);
  const teamJob = await expect(202, "POST", teamScan, manager);
  const job = `/jobs/${teamJob.jobId}`;
  const personalJobPath = `/jobs/${personalJob.jobId}`;
  const candidate = await prisma.url.findFirstOrThrow({ where: { urlBatchId: team.batchId } });
  const { recordScanOutcome, failQueueSubmission } = require("../src/lib/scanOutcomes");
  const personalUrl = await prisma.url.findFirstOrThrow({ where: { urlBatchId: personal.batchId } });
  await recordScanOutcome(personalJob.jobId, personalUrl.id, { technicalStatus: "OPERATIONAL" });
  await recordScanOutcome(teamJob.jobId, candidate.id, { technicalStatus: "OPERATIONAL" });
  const result = await prisma.scanResult.findFirstOrThrow({ where: { scanJobId: teamJob.jobId } });
  const resultPath = `/results/${result.id}`;
  const assign = `${ws}${resultPath}/assignment`;
  const record = await prisma.cacheRecord.findUniqueOrThrow({
    where: { scopeKey_urlFingerprint: { scopeKey: `w:${workspace.id}`, urlFingerprint: fingerprintOf(candidate.normalizedUrl) } },
  });
  const stale = { recordIds: [record.id] };
  const personalRecord = await prisma.cacheRecord.findFirstOrThrow({ where: { scopeKey: `u:${member.id}` } });
  const review = { decision: "CONFIRMED", reason: "Local verification" };

  await t.test("platform roles and identifier disclosure", async () => {
    await expect(401, "GET", job, null);
    const ordinary = [
      ["POST", "/workspaces", { name: "Test" }], ["POST", "/batches", upload()],
      ["GET", "/batches/saved"], ["POST", teamScan], ["GET", "/jobs"], ["GET", job],
      ["GET", job + "/diagnostics"], ["POST", job + "/retry"], ["GET", job + "/results"],
      ["GET", job + "/export"], ["GET", resultPath], ["GET", resultPath + "/reviews"],
      ["POST", resultPath + "/reviews", review], ["GET", cache], ["POST", "/cache/stale", stale],
      ["GET", "/review-assignments"], ["PUT", assign, { assigneeId: member.id }], ["DELETE", assign],
    ];
    for (const actor of [admin, operator, support]) {
      for (const [method, path, body] of ordinary) await expect(403, method, path, actor, body);
      await expect(403, "GET", "/jobs/2147483647", actor);
    }
    await expect(200, "GET", "/admin/jobs", admin);
    await expect(200, "GET", "/admin" + job + "/diagnostics", admin);
    for (const actor of [owner, operator, support]) await expect(403, "GET", "/admin" + job + "/diagnostics", actor);
    await expect(200, "GET", "/support/queue", support);
    await expect(403, "GET", "/support/queue", operator);
  });

  await t.test("personal and workspace scope, exports and member defaults", async () => {
    await expect(404, "POST", personalScan, owner);
    await expect(404, "GET", personalJobPath, manager);
    await expect(200, "GET", personalJobPath, member);
    await expect(404, "POST", "/batches", outsider, upload(workspace.id));
    await expect(404, "POST", teamScan, outsider);
    for (const path of [job, job + "/diagnostics", job + "/results", job + "/export", resultPath, resultPath + "/reviews", cache]) {
      await expect(404, "GET", path, outsider);
    }
    await expect(404, "POST", resultPath + "/reviews", outsider, review);
    await expect(404, "POST", "/cache/stale", outsider, stale);
    await expect(404, "GET", cache + "&cursor=" + personalRecord.id, member);
    await expect(404, "GET", "/cache?cursor=" + record.id, member);
    assert.equal((await expect(200, "GET", "/jobs", outsider)).total, 0);
    const saved = await expect(201, "POST", "/batches", member, upload(workspace.id));
    assert.ok((await expect(200, "GET", "/batches/saved", manager)).batches.some(({ id }) => id === saved.batchId));
    assert.deepEqual((await expect(200, "GET", "/batches/saved", outsider)).batches, []);
    for (const actor of [manager, member]) await expect(202, "POST", teamScan, actor);
    for (const path of [job, job + "/diagnostics", job + "/results", resultPath, resultPath + "/reviews", cache]) {
      await expect(200, "GET", path, member);
    }
    for (const format of ["csv", "xlsx"]) {
      const download = await call("GET", job + "/export?format=" + format, member);
      assert.equal(download.status, 200);
      assert.match(download.headers.get("content-disposition"), new RegExp(`\\.${format}"$`));
      assert.ok(download.data.length > 0);
    }
    await expect(201, "POST", resultPath + "/reviews", member, review);
    await expect(403, "PUT", assign, member, { assigneeId: owner.id });
    await expect(404, "PUT", assign, manager, { assigneeId: support.id });
    await expect(200, "PUT", assign, manager, { assigneeId: member.id });
    assert.equal((await expect(200, "GET", "/review-assignments", member)).assignments.length, 1);
    await expect(204, "DELETE", assign, owner);
    await expect(204, "DELETE", assign, manager);
    await expect(200, "PUT", assign, owner, { assigneeId: member.id });
  });

  let failedJob;
  await t.test("retry idempotency and queue failure contract", async () => {
    const batch = await expect(201, "POST", "/batches", member, upload(workspace.id, "queue-failure"));
    queueError = new Error("Simulated queue unavailable");
    const failed = await expect(503, "POST", `/batches/${batch.batchId}/scan`, member);
    queueError = undefined;
    failedJob = failed.jobId;
    assert.equal((await expect(200, "GET", `/jobs/${failedJob}`, member)).status, "FAILED");
    const pendingBefore = queued.length;
    const retryPath = `/jobs/${failedJob}/retry`;
    const replies = await Promise.all([call("POST", retryPath, member), call("POST", retryPath, manager)]);
    assert.deepEqual(replies.map(({ status }) => status).sort(), [200, 202]);
    assert.equal(replies[0].data.jobId, replies[1].data.jobId);
    assert.equal(queued.length, pendingBefore + 1);
    await expect(409, "POST", job + "/retry", member);
  });

  await t.test("archive and restore preserve scoped historical reads", async () => {
    await expect(409, "POST", ws + "/archive", owner);
    const processing = await prisma.scanJob.findMany({
      where: { batch: { workspaceId: workspace.id }, scanStatus: "PROCESSING" },
    });
    for (const pending of processing) await failQueueSubmission(pending.id);
    const archive1 = await expect(200, "POST", ws + "/archive", owner);
    const pendingBefore = queued.length;
    await expect(409, "POST", "/batches", member, upload(workspace.id));
    await expect(409, "POST", teamScan, member);
    await expect(409, "POST", `/jobs/${failedJob}/retry`, member);
    await expect(409, "POST", resultPath + "/reviews", member, review);
    await expect(409, "POST", "/cache/stale", member, stale);
    await expect(409, "POST", "/cache/stale", member, { recordIds: [record.id, personalRecord.id] });
    assert.equal((await prisma.cacheRecord.findUniqueOrThrow({ where: { id: personalRecord.id } })).cacheStatus, "FRESH");
    await expect(409, "DELETE", assign, manager);
    await expect(409, "PUT", assign, owner, { assigneeId: manager.id });
    await expect(404, "POST", "/cache/stale", outsider, stale);
    for (const path of [job, job + "/results", job + "/export", resultPath, resultPath + "/reviews", cache, "/review-assignments"]) {
      await expect(200, "GET", path, member);
    }
    assert.equal(queued.length, pendingBefore);
    assert.equal(await prisma.manualReview.count({ where: { scanResultId: result.id } }), 1);
    await expect(200, "POST", ws + "/restore", owner, { password, expectedArchivedAt: archive1.workspace.archivedAt });
    assert.deepEqual(await expect(200, "POST", "/cache/stale", member, stale), { updated: 1 });
    await expect(204, "POST", "/auth/me/archive", outsider, { password });
    await expect(401, "POST", "/batches", outsider, upload());
    await expect(401, "GET", "/jobs", outsider);
  });

  await t.test("legacy in-flight result can finish without changing archived cache", async () => {
    const batch = await expect(201, "POST", "/batches", member, upload(workspace.id, "legacy-worker"));
    const url = await prisma.url.findFirstOrThrow({ where: { urlBatchId: batch.batchId } });
    const archive2 = await expect(200, "POST", ws + "/archive", owner);
    const legacyJob = await prisma.scanJob.create({
      data: { urlBatchId: batch.batchId, initiatedByUserId: member.id, totalUrls: 1, scanStatus: "PROCESSING" },
    });
    await recordScanOutcome(legacyJob.id, url.id, { technicalStatus: "OPERATIONAL" });
    assert.equal((await expect(200, "GET", `/jobs/${legacyJob.id}`, member)).status, "COMPLETED");
    assert.equal(await prisma.cacheRecord.count({ where: { workspaceId: workspace.id, normalizedUrl: url.normalizedUrl } }), 0);
    await expect(200, "POST", ws + "/restore", owner, { password, expectedArchivedAt: archive2.workspace.archivedAt });
  });

  await t.test("concurrent removal wins before job creation", async () => {
    const batch = await expect(201, "POST", "/batches", member, upload(workspace.id));
    const pendingBefore = queued.length;
    const { promise: rowLocked, resolve: locked } = Promise.withResolvers();
    const { promise: releaseRow, resolve: release } = Promise.withResolvers();
    const blocker = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT user_id FROM workspace_member WHERE workspace_id = ${workspace.id} AND user_id = ${member.id} FOR UPDATE`;
      locked();
      await releaseRow;
    }, { timeout: 10000 });
    await Promise.race([rowLocked, blocker]);
    const removal = call("DELETE", ws + "/members/" + member.id, owner);
    let scan;
    try {
      const deadline = Date.now() + 4000;
      while (true) {
        const [lock] = await prisma.$queryRaw`SELECT EXISTS (
          SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND classid = 1845087321 AND objid = 2 AND granted
        ) AS held`;
        if (lock.held) break;
        assert.ok(Date.now() < deadline, "Membership removal did not hold the lifecycle lock");
        await delay(10);
      }
      scan = call("POST", `/batches/${batch.batchId}/scan`, member);
    } finally {
      release();
      await blocker;
      assert.equal((await removal).status, 204);
    }
    assert.equal((await scan).status, 404);
    assert.equal(await prisma.scanJob.count({ where: { urlBatchId: batch.batchId } }), 0);
    assert.equal(queued.length, pendingBefore);
    await expect(404, "POST", `/jobs/${failedJob}/retry`, member);
    assert.deepEqual((await expect(200, "GET", "/review-assignments", member)).assignments, []);
  });

  await t.test("committed submission survives later removal and queues once", async () => {
    await addMember(member, "MEMBER");
    const batch = await expect(201, "POST", "/batches", member, upload(workspace.id));
    const { promise: queuedJob, resolve: reachedQueue } = Promise.withResolvers();
    const { promise: finishResponse, resolve: release } = Promise.withResolvers();
    afterEnqueue = async () => {
      reachedQueue();
      await finishResponse;
    };
    const pendingBefore = queued.length;
    const submitted = call("POST", `/batches/${batch.batchId}/scan`, member);
    try {
      await Promise.race([queuedJob, submitted.then(({ status }) => assert.fail(`Missing queue callback: ${status}`))]);
      await expect(204, "DELETE", ws + "/members/" + member.id, owner);
    } finally {
      release();
      afterEnqueue = undefined;
    }
    const { status, data } = await submitted;
    assert.equal(status, 202);
    assert.equal(queued.length, pendingBefore + 1);
    assert.equal(queued.at(-1).data.jobId, data.jobId);
    await expect(404, "GET", `/jobs/${data.jobId}`, member);
    await expect(200, "GET", `/jobs/${data.jobId}`, owner);
  });
  await t.test("owner actions are limited by the current workspace membership", async () => {
    const delegate = "WORKSPACE_OWNER_DELEGATION_REQUIRED";
    assert.equal((await expect(403, "POST", "/batches", owner, upload(workspace.id))).code, delegate);
    await prisma.cacheRecord.update({ where: { id: record.id }, data: {
      cacheStatus: "FRESH", expiresAt: new Date(Date.now() + 60000),
    } });
    for (const [path, body] of [
      [teamScan], [job + "/retry"], [job + "/revalidate"],
      ["/cache/stale", stale], [resultPath + "/reviews", review],
    ]) {
      assert.equal((await expect(403, "POST", path, owner, body)).code, delegate);
    }
    assert.equal((await expect(403, "PUT", assign, manager, { assigneeId: owner.id })).code, delegate);
    await expect(200, "GET", job + "/results", owner);
    await expect(200, "GET", job + "/export?format=csv", owner);
    await expect(200, "GET", ws + "/members", manager);
    assert.equal((await expect(403, "POST", ws + "/invitations", manager, { email: "member@example.test" })).code,
      "WORKSPACE_OWNER_REQUIRED");
    const nonMember = await account();
    const retired = await expect(410, "POST", ws + "/members", owner, { userId: nonMember.id, role: "ADMIN" });
    assert.equal(retired.code, "WORKSPACE_INVITATION_REQUIRED");
    assert.equal(await prisma.workspaceMember.count({ where: { workspaceId: workspace.id, userId: nonMember.id } }), 0);
    await expect(404, "POST", ws + "/members", nonMember, { userId: owner.id });
    const ownBatch = await expect(201, "POST", "/batches", owner, upload());
    const ownJob = await expect(202, "POST", "/batches/" + ownBatch.batchId + "/scan", owner);
    assert.ok(ownJob.jobId);
  });

});

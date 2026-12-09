const assert = require("node:assert/strict");
const { once } = require("node:events");
const { randomBytes, randomUUID } = require("node:crypto");
const { test } = require("node:test");

const db = new URL(process.env.DATABASE_URL);
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(db.hostname));
assert.match(db.pathname, /^\/tracelink_d07_test(?:_[a-z0-9]+)?$/);
process.env.NODE_ENV = "test";
process.env.LOG_TO_MONGODB = "false";
process.env.MAIL_PROVIDER = "disabled";

const prisma = require("../src/lib/prisma");
const { hashToken } = require("../src/lib/accountSession");
const { hashPassword } = require("../src/lib/password");
const express = require("express");

require.cache[require.resolve("../src/queue/queue")] = {
  exports: { hasScanWorker: async () => true, scanQueue: { addBulk: async () => {} } },
};

test("D-07 direct API permissions against disposable PostgreSQL", async (t) => {
  const app = express();
  app.use(express.json());
  for (const name of ["auth", "admin", "workspaces", "scan", "cache", "batches"]) app.use("/api", require(`../src/routes/${name}`));
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  });
  await once(server, "listening");

  async function call(method, path, actor, body) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method,
      headers: { Authorization: `Bearer ${actor.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return { status: response.status, data: response.headers.get("content-type")?.includes("application/json")
      ? await response.json() : await response.text() };
  }

  async function expect(status, method, path, actor, body) {
    const response = await call(method, path, actor, body);
    assert.equal(response.status, status, `${method} ${path}: ${JSON.stringify(response.data)}`);
    return response.data;
  }

  const password = "Local D06 sample password";
  const passwordHash = await hashPassword(password);
  async function account(internalRole = "USER") {
    const token = randomBytes(32).toString("base64url");
    const user = await prisma.user.create({ data: {
      email: `${randomUUID()}@example.test`, fullName: "Local fixture", internalRole, passwordHash,
      sessions: { create: { tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 3600000) } },
    } });
    return { ...user, token };
  }

  const owner = await account();
  const manager = await account();
  const assignee = await account();
  const outsider = await account();
  const platform = await account("ADMIN");
  const { workspace } = await expect(201, "POST", "/workspaces", owner, { name: "Review fixtures" });
  const ws = `/workspaces/${workspace.id}`;
  const add = (actor, role = "MEMBER") => prisma.workspaceMember.create({ data: { workspaceId: workspace.id, userId: actor.id, role } });
  await add(manager, "ADMIN");
  await add(assignee);
  const batch = await prisma.urlBatch.create({ data: {
    workspaceId: workspace.id, uploadedByUserId: owner.id, batchName: "Review fixtures",
    sourceFilename: "fixture.csv", sourceFileType: "csv",
  } });

  async function fixture(previous) {
    const url = previous ? { id: previous.urlId } : await prisma.url.create({ data: {
      urlBatchId: batch.id, sourceRowNumber: 1, originalUrl: "https://fixture.example.test",
      normalizedUrl: "https://fixture.example.test", inputStatus: "VALID", isProcessable: true,
    } });
    const job = await prisma.scanJob.create({ data: {
      urlBatchId: batch.id, initiatedByUserId: owner.id, totalUrls: 1, scanStatus: "COMPLETED",
      ...(previous && { retryOfJobId: previous.scanJobId, revalidationDepth: 1 }),
    } });
    const result = await prisma.scanResult.create({ data: {
      scanJobId: job.id, urlId: url.id, checkedAt: new Date(), technicalStatus: "OPERATIONAL",
    } });
    const endpoint = `/results/${result.id}`;
    return { ...result, endpoint, assignment: ws + endpoint + "/assignment", reviews: endpoint + "/reviews" };
  }

  const confirm = { decision: "CONFIRMED", reason: "Observed fixture" };
  const override = { decision: "OVERRIDDEN", overrideStatus: "BROKEN", reason: "Fixture issue" };
  const assign = async (result, target, actor = owner, extra = {}) =>
    (await expect(200, "PUT", result.assignment, actor, { assigneeId: target.id, ...extra })).assignment;
  const history = async (result, actor = owner) => (await expect(200, "GET", result.assignment, actor)).assignments;


  const policy = ws + "/permissions";
  const settings = {
    memberCanSubmitScans: false, memberCanRefreshScans: false, memberCanReview: false, memberCanExport: false,
  };

  await t.test("defaults, strict partial settings, role and workspace isolation", async () => {
    assert.ok(Object.values(workspace.memberPermissions).every(Boolean));
    await expect(403, "PATCH", policy, manager, settings);
    await expect(403, "PATCH", policy, assignee, settings);
    await expect(404, "PATCH", policy, outsider, settings);
    await expect(403, "PATCH", policy, platform, settings);
    for (const invalid of [[], {}, { memberCanReview: "false" }, { memberCanReview: false, unknown: true }, { memberCanExport: null }]) {
      await expect(400, "PATCH", policy, owner, invalid);
    }
    const list = async (actor) => (await expect(200, "GET", "/workspaces", actor)).workspaces.find(({ id }) => id === workspace.id);
    assert.ok(Object.values((await list(assignee)).memberPermissions).every(Boolean));
    await expect(200, "PATCH", policy, owner, settings);
    assert.deepEqual((await list(assignee)).memberPermissions, settings);
    assert.ok(Object.values((await list(assignee)).capabilities).every((value) => !value));
    assert.equal((await list(manager)).capabilities.review, true);
    assert.equal((await list(manager)).capabilities.editPermissions, false);
    const second = (await expect(201, "POST", "/workspaces", assignee, { name: "Independent scope" })).workspace;
    assert.equal(second.capabilities.review, false);
    assert.ok(Object.values(second.memberPermissions).every(Boolean));
    async function upload(workspaceId) {
      const form = new FormData();
      form.set("file", new Blob(["URL\nhttps://upload.example.test\n"], { type: "text/csv" }), "urls.csv");
      if (workspaceId) form.set("workspaceId", String(workspaceId));
      return fetch(`http://127.0.0.1:${server.address().port}/api/batches`, {
        method: "POST", headers: { Authorization: `Bearer ${assignee.token}` }, body: form,
      });
    }
    const rejected = await upload(workspace.id);
    assert.equal(rejected.status, 403);
    assert.equal((await rejected.json()).code, "WORKSPACE_PERMISSION_DISABLED");
    assert.equal((await upload(second.id)).status, 403);
    for (const id of [undefined]) {
      const allowed = await upload(id);
      const payload = await allowed.json();
      assert.equal(allowed.status, 201, JSON.stringify(payload));
      await expect(202, "POST", "/batches/" + payload.batchId + "/scan", assignee);
    }
  });

  await t.test("scan actions, exports and archived reads", async () => {
    const row = await fixture();
    const job = "/jobs/" + row.scanJobId;
    await expect(403, "POST", "/batches/" + batch.id + "/scan", assignee);
    await expect(403, "POST", job + "/retry", assignee);
    await expect(403, "POST", job + "/revalidate", assignee);
    assert.equal((await expect(200, "GET", job + "/revalidation", assignee)).permissionDisabled, true);
    await expect(200, "GET", row.endpoint, assignee);
    await expect(200, "GET", row.reviews, assignee);
    await expect(403, "GET", job + "/export?format=csv", assignee);
    await expect(403, "GET", job + "/export?format=xlsx", assignee);
    await expect(200, "GET", job + "/export?format=csv", manager);
    await expect(200, "GET", job + "/export?format=xlsx", owner);
    await expect(404, "GET", job + "/export", outsider);
    await expect(403, "GET", job + "/export", platform);
    const cache = await prisma.cacheRecord.create({ data: {
      workspaceId: workspace.id, scanResultId: row.id, scopeKey: "w:" + workspace.id,
      normalizedUrl: "https://fixture.example.test", urlFingerprint: "d07-fixture",
      checkedAt: new Date(), expiresAt: new Date(Date.now() + 300000),
    } });
    const cacheList = await expect(200, "GET", "/cache?workspaceId=" + workspace.id, assignee);
    assert.ok(cacheList.records.some(({ id }) => id === cache.id));
    await expect(403, "POST", "/cache/stale", assignee, { recordIds: [cache.id] });
    assert.equal((await prisma.cacheRecord.findUnique({ where: { id: cache.id } })).cacheStatus, "FRESH");
    await expect(200, "POST", "/cache/stale", manager, { recordIds: [cache.id] });
    const archive1 = await expect(200, "POST", ws + "/archive", owner);
    await expect(409, "PATCH", policy, owner, { memberCanExport: true });
    await expect(409, "POST", row.reviews, manager, confirm);
    await expect(200, "GET", row.endpoint, assignee);
    await expect(403, "GET", job + "/export", assignee);
    await expect(200, "GET", job + "/export", manager);
    await expect(200, "POST", ws + "/restore", owner, { password, expectedArchivedAt: archive1.workspace.archivedAt });
    await expect(200, "PATCH", policy, owner, { memberCanExport: true });
    await expect(200, "GET", job + "/export", assignee);
  });

  await t.test("assignment remains open while paused, and resumes with the exact review", async () => {
    const row = await fixture();
    await expect(403, "PUT", row.assignment, manager, { assigneeId: assignee.id });
    await expect(200, "PATCH", policy, owner, { memberCanReview: true });
    const open = await assign(row, assignee, manager);
    await expect(200, "PATCH", policy, owner, { memberCanReview: false });
    const ownAssignments = async () => (await expect(200, "GET", "/review-assignments", assignee)).assignments.find(({ id }) => id === open.id);
    assert.equal((await ownAssignments()).reviewPaused, true);
    await expect(403, "POST", row.reviews, assignee, confirm);
    await expect(201, "POST", row.reviews, manager, override);
    assert.equal((await history(row))[0].status, "OPEN");
    await expect(200, "PATCH", policy, owner, { memberCanReview: true });
    assert.equal((await ownAssignments()).reviewPaused, false);
    const review = await expect(201, "POST", row.reviews, assignee, confirm);
    assert.equal((await history(row))[0].completedReviewId, review.id);
  });

  await t.test("concurrent review and policy change preserve the admitted state", async () => {
    const row = await fixture();
    await assign(row, assignee);
    const [policyUpdate, review] = await Promise.all([
      call("PATCH", policy, owner, { memberCanReview: false }),
      call("POST", row.reviews, assignee, confirm),
    ]);
    assert.equal(policyUpdate.status, 200);
    assert.ok([201, 403].includes(review.status));
    const current = (await history(row))[0];
    assert.equal(current.status, review.status === 201 ? "COMPLETED" : "OPEN");
    assert.equal(current.completedReviewId, review.status === 201 ? review.data.id : null);
    await expect(403, "POST", row.reviews, assignee, confirm);
  });

  await t.test("concurrent assignment and initial scan admission use the same policy ordering", async () => {
    const row = await fixture();
    await expect(200, "PATCH", policy, owner, { memberCanReview: true, memberCanSubmitScans: true });
    const [update, assigned, launched] = await Promise.all([
      call("PATCH", policy, owner, { memberCanReview: false, memberCanSubmitScans: false }),
      call("PUT", row.assignment, manager, { assigneeId: assignee.id }),
      call("POST", "/batches/" + batch.id + "/scan", assignee),
    ]);
    assert.equal(update.status, 200);
    assert.ok([200, 403].includes(assigned.status));
    assert.ok([202, 403].includes(launched.status));
    const records = await history(row);
    assert.equal(records.length, assigned.status === 200 ? 1 : 0);
    await expect(403, "POST", "/batches/" + batch.id + "/scan", assignee);
  });
});

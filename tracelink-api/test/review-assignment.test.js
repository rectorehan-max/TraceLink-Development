const assert = require("node:assert/strict");
const { once } = require("node:events");
const { randomBytes, randomUUID } = require("node:crypto");
const { test } = require("node:test");

const db = new URL(process.env.DATABASE_URL);
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(db.hostname));
assert.match(db.pathname, /^\/tracelink_d06_test(?:_[a-z0-9]+)?$/);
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

test("D-06 direct API lifecycle against disposable PostgreSQL", async (t) => {
  const app = express();
  app.use(express.json());
  for (const name of ["auth", "admin", "workspaces", "scan"]) app.use("/api", require(`../src/routes/${name}`));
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

  async function fixture(previous, scopeBatch = batch) {
    const url = previous ? { id: previous.urlId } : await prisma.url.create({ data: {
      urlBatchId: scopeBatch.id, sourceRowNumber: 1, originalUrl: "https://fixture.example.test",
      normalizedUrl: "https://fixture.example.test", inputStatus: "VALID",
    } });
    const job = await prisma.scanJob.create({ data: {
      urlBatchId: scopeBatch.id, initiatedByUserId: owner.id, totalUrls: 1, scanStatus: "COMPLETED",
      ...(previous && { retryOfJobId: previous.scanJobId, revalidationDepth: 1 }),
    } });
    const result = await prisma.scanResult.create({ data: {
      scanJobId: job.id, urlId: url.id, checkedAt: new Date(), technicalStatus: "OPERATIONAL",
    } });
    const endpoint = `/results/${result.id}`;
    return { ...result, endpoint, assignment: "/workspaces/" + scopeBatch.workspaceId + endpoint + "/assignment", reviews: endpoint + "/reviews" };
  }

  const confirm = { decision: "CONFIRMED", reason: "Observed fixture" };
  const override = { decision: "OVERRIDDEN", overrideStatus: "BROKEN", reason: "Fixture issue" };
  const assign = async (result, target, actor = owner, extra = {}) =>
    (await expect(200, "PUT", result.assignment, actor, { assigneeId: target.id, ...extra })).assignment;
  const history = async (result, actor = owner) => (await expect(200, "GET", result.assignment, actor)).assignments;

  await t.test("scope, exact completion, repeated/concurrent reviews and same-result restart", async () => {
    const row = await fixture();
    const earlier = await expect(201, "POST", row.reviews, assignee, confirm);
    await expect(403, "PUT", row.assignment, assignee, { assigneeId: owner.id });
    await expect(403, "PUT", row.assignment, platform, { assigneeId: owner.id });
    await expect(404, "PUT", row.assignment, owner, { assigneeId: outsider.id });
    await expect(404, "GET", row.assignment, outsider);
    const open = await assign(row, assignee, manager);
    assert.equal((await assign(row, assignee)).id, open.id);
    await expect(400, "POST", row.reviews, assignee, { decision: "CONFIRMED" });
    await expect(201, "POST", row.reviews, manager, override);
    assert.equal((await expect(200, "GET", row.endpoint, assignee)).effectiveStatus, "BROKEN");
    assert.equal((await history(row))[0].status, "OPEN");
    const reviews = await Promise.all([confirm, confirm].map((body) => expect(201, "POST", row.reviews, assignee, body)));
    const [completed] = await history(row);
    assert.equal(completed.status, "COMPLETED");
    assert.equal(completed.completedReviewId, Math.min(...reviews.map(({ id }) => id)));
    assert.notEqual(completed.completedReviewId, earlier.id);
    assert.equal((await expect(200, "GET", row.endpoint, assignee)).effectiveStatus, "OPERATIONAL");
    assert.equal((await assign(row, assignee)).id, open.id);
    await expect(409, "DELETE", row.assignment, owner);

    const followup = await fixture(row);
    assert.deepEqual(await history(followup), []);
    await expect(201, "POST", followup.reviews, assignee, confirm);
    assert.deepEqual(await history(followup), []);
    assert.equal((await history(row))[0].completedReviewId, completed.completedReviewId);
    const restarted = await assign(row, assignee, manager, { restart: true });
    assert.equal(restarted.status, "OPEN");
    assert.notEqual(restarted.id, open.id);
    assert.equal((await assign(row, assignee, manager, { restart: true })).id, restarted.id);
  });

  await t.test("reassignment preserves the old row, cancellation repeats, assignee history stays scoped", async () => {
    const row = await fixture();
    const original = await assign(row, assignee);
    const current = await assign(row, manager);
    const before = await history(row, assignee);
    assert.deepEqual(before.map(({ id, cancellationReason }) => [id, cancellationReason]), [[original.id, "REASSIGNED"]]);
    await expect(201, "POST", row.reviews, assignee, confirm);
    assert.equal((await history(row))[0].status, "OPEN");
    await expect(204, "DELETE", row.assignment, owner);
    await expect(204, "DELETE", row.assignment, owner);
    const [cancelled, replaced] = await history(row);
    assert.equal(cancelled.id, current.id);
    assert.equal(cancelled.cancellationReason, "CANCELLED_BY_MANAGER");
    assert.equal(replaced.id, original.id);
    assert.ok((await expect(200, "GET", "/review-assignments?status=CANCELLED", assignee))
      .assignments.some(({ id }) => id === original.id));
    assert.ok(!(await expect(200, "GET", "/review-assignments", assignee))
      .assignments.some(({ id }) => id === original.id));
  });

  await t.test("review versus reassign and cancel keeps exactly one terminal outcome per assignment", async () => {
    for (const reassign of [false, true]) {
      const row = await fixture();
      const original = await assign(row, assignee);
      const [review, change] = await Promise.all([
        expect(201, "POST", row.reviews, assignee, confirm),
        reassign ? assign(row, manager) : call("DELETE", row.assignment, owner),
      ]);
      const assignments = await history(row);
      const prior = assignments.find(({ id }) => id === original.id);
      if (prior.status === "COMPLETED") {
        assert.equal(prior.completedReviewId, review.id);
        if (!reassign) assert.equal(change.status, 409);
      } else {
        assert.equal(prior.status, "CANCELLED");
        assert.equal(prior.completedReviewId, null);
        if (!reassign) assert.equal(change.status, 204);
      }
      if (reassign) assert.equal(assignments[0].status, "OPEN");
    }
  });

  await t.test("archive race freezes open work, restore resumes it, removal cancels it", async () => {
    const row = await fixture();
    const open = await assign(row, assignee);
    const [review, archiveResult] = await Promise.all([
      call("POST", row.reviews, assignee, confirm),
      expect(200, "POST", ws + "/archive", owner),
    ]);
    assert.ok([201, 409].includes(review.status));
    const [archived] = await history(row);
    assert.equal(archived.id, open.id);
    assert.equal(archived.completedReviewId, review.status === 201 ? review.data.id : null);
    await expect(409, "PUT", row.assignment, owner, { assigneeId: manager.id });
    await expect(409, "DELETE", row.assignment, owner);
    await expect(409, "POST", row.reviews, assignee, confirm);
    await expect(200, "POST", ws + "/restore", owner, { password, expectedArchivedAt: archiveResult.workspace.archivedAt });
    const pending = await assign(row, assignee, owner, { restart: true });
    const [removedReview] = await Promise.all([
      call("POST", row.reviews, assignee, confirm),
      expect(204, "DELETE", ws + `/members/${assignee.id}`, owner),
    ]);
    assert.ok([201, 404].includes(removedReview.status));
    const [resolved] = await history(row);
    assert.equal(resolved.id, pending.id);
    assert.equal(resolved.status, removedReview.status === 201 ? "COMPLETED" : "CANCELLED");
    if (removedReview.status === 404) assert.equal(resolved.cancellationReason, "MEMBER_REMOVED");
    await expect(404, "GET", row.assignment, assignee);
    assert.deepEqual((await expect(200, "GET", "/review-assignments?status=ALL", assignee)).assignments, []);
    await add(assignee);
    assert.equal((await history(row))[0].status, resolved.status);
  });

  await t.test("eligible workspace role change keeps work, platform role and closure retire it", async () => {
    const row = await fixture();
    const open = await assign(row, assignee);
    await expect(200, "PATCH", ws + `/members/${assignee.id}`, owner, { role: "ADMIN" });
    assert.equal((await history(row))[0].id, open.id);
    await expect(200, "PATCH", `/admin/users/${assignee.id}`, platform, { password, internalRole: "SUPPORT" });
    assert.equal((await history(row))[0].cancellationReason, "ASSIGNEE_INELIGIBLE");
    await expect(404, "PUT", row.assignment, owner, { assigneeId: assignee.id });
    const next = await assign(row, manager);
    const [review] = await Promise.all([
      call("POST", row.reviews, manager, confirm),
      expect(204, "DELETE", "/auth/me", manager, { password, confirm: "DELETE" }),
    ]);
    assert.ok([201, 401].includes(review.status));
    const [closed] = await history(row);
    assert.equal(closed.id, next.id);
    assert.equal(closed.status, review.status === 201 ? "COMPLETED" : "CANCELLED");
    assert.equal(closed.completedReviewId, review.status === 201 ? review.data.id : null);
    if (review.status === 401) assert.equal(closed.cancellationReason, "ASSIGNEE_INELIGIBLE");
    await expect(401, "GET", "/review-assignments", manager);
  });
  await t.test("ownership transfer and competing assignment preserve workspace scope and history", async () => {
    const successor = await account();
    await add(successor, "ADMIN");
    const row = await fixture();
    const second = await fixture();
    const first = await assign(row, successor);
    const competing = await Promise.all([
      call("POST", ws + "/transfer", owner, { userId: successor.id, password }),
      call("PUT", second.assignment, successor, { assigneeId: successor.id }),
    ]);
    assert.equal(competing[0].status, 200);
    assert.ok([200, 403].includes(competing[1].status));
    const historyAfter = await history(row, successor);
    assert.equal(historyAfter[0].id, first.id);
    assert.equal(historyAfter[0].status, "CANCELLED");
    assert.equal(historyAfter[0].cancellationReason, "ASSIGNEE_BECAME_OWNER");
    assert.equal(historyAfter[0].resolvedById, owner.id);
    assert.equal(await prisma.reviewAssignment.count({ where: { assigneeId: successor.id, status: "OPEN" } }), 0);
    assert.equal((await expect(403, "PUT", row.assignment, successor, { assigneeId: successor.id })).code,
      "WORKSPACE_OWNER_DELEGATION_REQUIRED");
    const another = (await expect(201, "POST", "/workspaces", outsider, { name: "Other scope" })).workspace;
    await prisma.workspaceMember.create({ data: { workspaceId: another.id, userId: successor.id, role: "ADMIN" } });
    const otherBatch = await prisma.urlBatch.create({ data: {
      workspaceId: another.id, uploadedByUserId: successor.id, batchName: "Other scope",
      sourceFilename: "fixture.csv", sourceFileType: "csv",
    } });
    const other = await fixture(undefined, otherBatch);
    const allowed = await assign(other, successor, successor);
    const open = await expect(200, "GET", "/review-assignments?status=OPEN", successor);
    assert.deepEqual(open.assignments.map(({ id }) => id), [allowed.id]);
    const { workspaces } = await expect(200, "GET", "/workspaces", successor);
    assert.equal(workspaces.find(({ id }) => id === workspace.id).capabilities.review, false);
    assert.equal(workspaces.find(({ id }) => id === another.id).capabilities.receiveReviewAssignments, true);
  });

});

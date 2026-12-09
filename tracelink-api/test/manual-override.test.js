
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { randomBytes, randomUUID } = require("node:crypto");
const { test } = require("node:test");
const express = require("express");

const database = new URL(process.env.DATABASE_URL);
assert.equal(database.hostname, "127.0.0.1");
assert.match(database.pathname, /^\/tracelink_d05_test(?:_[a-z0-9]+)?$/);
process.env.LOG_TO_MONGODB = "false";
const prisma = require("../src/lib/prisma");
const { hashToken } = require("../src/lib/accountSession");
const ExcelJS = require("exceljs");
const { parse } = require("csv-parse/sync");

const queued = [];
require.cache[require.resolve("../src/queue/queue")] = {
  exports: {
    hasScanWorker: async () => true,
    scanQueue: { addBulk: async (tasks) => {
      queued.push(...tasks);
    } },
  },
};

const counts = { fetch: 0, extract: 0, evaluate: 0 };
function count(name, fn) {
  return (...args) => {
    counts[name]++;
    return fn(...args);
  };
}
for (const [file, fn, stage] of [
  ["analyzePage", "analyzeHtml", "extract"],
  ["mockEvaluator", "evaluateMock", "evaluate"],
]) {
  const module = require(`../src/lib/${file}`);
  module[fn] = count(stage, module[fn]);
}
// Keep the real worker's guard call in place and allow only our inert fixture hostname.
const http = global.fetch;
const fixtureOrigin = "https://fixture.example.test";
require.cache[require.resolve("../src/lib/urlGuard")] = {
  exports: { blockedReason: async (url) =>
    new URL(url).origin === fixtureOrigin ? null : "Outside test fixture" },
};
const paragraph = "TraceLink keyword testing checks page structure, target relevance, quality, and other analysis. ";
const fixture = `<html><head><title>A fixture</title></head><body><h1>Keyword</h1><p>${paragraph.repeat(12)}</p></body></html>`;
const { processScanTask } = require("../src/worker");
const { scopeOf, fingerprintOf } = require("../src/lib/scanCache");

async function account(internalRole = "USER") {
  const token = randomBytes(32).toString("base64url");
  const row = await prisma.user.create({ data: {
    email: `${randomUUID()}@example.test`, fullName: "D05 fixture", internalRole, passwordHash: "unused",
    sessions: { create: { tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 3600000) } },
  } });
  return { ...row, token };
}

test("D-05 against disposable PostgreSQL and controlled fixtures", async (t) => {
  const app = express();
  app.use(express.json());
  for (const name of ["batches", "scan", "cache", "workspaces"]) {
    app.use("/api", require(`../src/routes/${name}`));
  }
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    global.fetch = http;
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  });
  await once(server, "listening");
  global.fetch = count("fetch", async (url) => {
    assert.equal(new URL(url).origin, fixtureOrigin);
    const status = Number(new URL(url).searchParams.get("status") || 200);
    return new Response(fixture, { status, headers: { "Content-Type": "text/html" } });
  });

  const owner = await account();
  const outsider = await account();
  const manager = await account();
  const admin = await account("ADMIN");


  const workspace = await prisma.workspace.create({ data: {
    name: "D05 fixtures", createdById: owner.id,
    members: { create: [{ userId: owner.id, role: "OWNER" }, { userId: manager.id, role: "ADMIN" }] },
  } });

  async function request(method, path, actor, body) {
    const headers = actor ? { Authorization: `Bearer ${actor.token}` } : {};
    const response = await http(`http://127.0.0.1:${server.address().port}/api${path}`, { method, headers, body });
    return { status: response.status, json: response.headers.get("content-type")?.includes("application/json")
      ? await response.json() : Buffer.from(await response.arrayBuffer()) };
  }
  async function expect(status, method, path, actor, body) {
    const result = await request(method, path, actor, body);
    assert.equal(result.status, status, `${method} ${path}: ${JSON.stringify(result.json)}`);
    return result.json;
  }
  async function upload(paths, { keyword = "keyword", workspaceId, actor = workspaceId ? manager : owner } = {}) {
    const form = new FormData();
    form.set("file", new Blob([`url\n${paths.map((p) => fixtureOrigin + p).join("\n")}\n`]), "fixture.csv");
    form.set("targetKeyword", keyword);
    if (workspaceId) form.set("workspaceId", workspaceId);
    const { batchId } = await expect(201, "POST", "/batches", actor, form);
    return prisma.urlBatch.findUniqueOrThrow({ where: { id: batchId }, include: { urls: { orderBy: { id: "asc" } } } });
  }
  async function start(batch, actor = batch.workspaceId ? manager : owner) {
    return expect(202, "POST", `/batches/${batch.id}/scan`, actor);
  }
  async function run(jobId) {
    const tasks = queued.filter(({ data }) => data.jobId === jobId);
    for (const task of tasks) await processScanTask({ ...task, attemptsMade: 2 });
    return tasks;
  }
  function cacheKey(batch, index = 0) {
    return { scopeKey_urlFingerprint: {
      scopeKey: scopeOf(batch).scopeKey,
      urlFingerprint: fingerprintOf(batch.urls[index].normalizedUrl),
    } };
  }
  function expire(batch, index) {
    return prisma.cacheRecord.update({ where: cacheKey(batch, index), data: { expiresAt: new Date(0) } });
  }

  const batch = await upload(["/reviewed", "/untouched"], { workspaceId: workspace.id });
  const { jobId } = await start(batch);
  await run(jobId);
  const job = `/jobs/${jobId}`;
  const initial = await expect(200, "GET", job + "/results", owner);
  const resultId = initial.results[0].resultId;
  const resultPath = `/results/${resultId}`;
  const reviewsPath = resultPath + "/reviews";
  const original = await prisma.scanResult.findUniqueOrThrow({ where: { id: resultId } });
  const cacheBefore = await prisma.cacheRecord.findUniqueOrThrow({ where: cacheKey(batch) });
  const jobBefore = await prisma.scanJob.findUniqueOrThrow({ where: { id: jobId } });
  const override = (overrideStatus) => ({
    decision: "OVERRIDDEN", overrideStatus, reason: "Local review evidence",
  });
  const confirmed = { decision: "CONFIRMED", reason: "Confirmed automated finding" };
  const write = (body, actor = manager, status = 201) => expect(status, "POST", reviewsPath, actor,
    new Blob([JSON.stringify(body)], { type: "application/json" }));

  await t.test("scope, result projections, filter counts and downloaded contents", async () => {
    await write(override("BROKEN"), outsider, 404);
    await write(override("BROKEN"), admin, 403);
    await write(override("INVALID"), manager, 400);
    for (const path of [job + "/export", job + "/results", resultPath, reviewsPath]) {
      await expect(404, "GET", path, outsider);
      await expect(403, "GET", path, admin);
    }
    const review = await write(override("BROKEN"));
    const detail = await expect(200, "GET", resultPath, owner);
    assert.equal(detail.technicalResult.technicalStatus, "OPERATIONAL");
    assert.equal(detail.effectiveStatus, "BROKEN");
    assert.equal(detail.manualReviews[0].reason, review.reason);

    const data = await expect(200, "GET", job + "/results?status=BROKEN", owner);
    assert.equal(data.results.length, 1);
    assert.deepEqual(data.summary.byStatus, { BROKEN: 1, OPERATIONAL: 1 });
    assert.deepEqual(data.summary.byOriginalStatus, { OPERATIONAL: 2 });
    assert.equal(data.summary.scannedCount, 2);
    const row = data.results[0];
    assert.equal(row.status, "BROKEN");
    assert.equal(row.effectiveStatus, "BROKEN");
    assert.equal(row.automatedStatus, "OPERATIONAL");
    assert.equal(row.httpStatus, 200);
    assert.equal(row.latestReview.id, review.id);
    assert.equal(row.latestReview.reason, undefined);

    const csv = await expect(200, "GET", job + "/export?format=csv&status=BROKEN", owner);
    const [csvRow] = parse(csv, { columns: true, bom: true });
    const expected = {
      "Effective Status": "BROKEN", "Original Status": "OPERATIONAL",
      "Review ID": String(review.id), "Review Decision": "OVERRIDDEN",
      "Reviewer ID": String(manager.id), "Reviewed At (UTC)": review.createdAt, "HTTP Status": "200",
    };
    for (const [key, value] of Object.entries(expected)) assert.equal(csvRow[key], value, key);
    const xlsx = await expect(200, "GET", job + "/export?format=xlsx&status=BROKEN", owner);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(xlsx);
    const sheet = workbook.getWorksheet("Results");
    assert.equal(sheet.rowCount, 2);
    const headers = sheet.getRow(1).values;
    for (const [key, value] of Object.entries(expected)) {
      assert.equal(String(sheet.getRow(2).getCell(headers.indexOf(key)).value), value, key);
    }
    assert.ok(workbook.getWorksheet("Summary").getColumn(1).values.includes("Original status breakdown (whole job)"));
  });

  await t.test("append-only concurrent reviews, ties and confirmation", async () => {
    const written = await Promise.all([write(override("TIMEOUT")), write(override("RESTRICTED"))]);
    const max = written.reduce((latest, review) => review.id > latest.id ? review : latest);
    await prisma.manualReview.updateMany({
      where: { scanResultId: resultId }, data: { createdAt: new Date("2026-12-08T08:00:00Z") },
    });
    const history = await expect(200, "GET", reviewsPath, owner);
    assert.equal(history.reviews.length, 3);
    assert.equal(history.reviews[0].id, max.id);
    assert.equal(history.effectiveStatus, max.overrideStatus);
    assert.equal((await expect(200, "GET", job + "/results", owner)).results[0].status, max.overrideStatus);
    const confirmation = await write(confirmed);
    const current = await expect(200, "GET", reviewsPath, owner);
    assert.equal(current.effectiveStatus, "OPERATIONAL");
    assert.equal(current.reviews[0].id, confirmation.id);
    await expect(400, "GET", job + "/export?status=BROKEN", owner);
    await write(override("BROKEN"));
  });

  await t.test("cache reuse, revalidation lineage and archived workspace", async () => {
    assert.deepEqual(await prisma.cacheRecord.findUniqueOrThrow({ where: cacheKey(batch) }), cacheBefore);
    assert.deepEqual(await prisma.scanJob.findUniqueOrThrow({ where: { id: jobId } }), jobBefore);
    assert.deepEqual(await prisma.scanResult.findUniqueOrThrow({ where: { id: resultId } }), original);
    const requestCount = counts.fetch;
    const warm = (await start(batch)).jobId;
    await run(warm);
    assert.equal(counts.fetch, requestCount);
    const warmRows = await expect(200, "GET", `/jobs/${warm}/results`, owner);
    assert.equal(warmRows.results[0].status, "OPERATIONAL");
    assert.equal(warmRows.results[0].latestReview, null);
    await expire(batch);
    const preview = await expect(200, "GET", job + "/revalidation", owner);
    assert.deepEqual(preview.eligibleUrlIds, [batch.urls[0].id]);
    const child = (await expect(202, "POST", job + "/revalidate", manager)).jobId;
    await run(child);
    const childRows = await expect(200, "GET", `/jobs/${child}/results`, owner);
    assert.equal(childRows.retryOfJobId, jobId);
    assert.equal(childRows.results[0].status, "OPERATIONAL");
    assert.equal(childRows.results[0].latestReview, null);
    assert.equal(childRows.results[1].status, "NOT_SELECTED");
    await expect(200, "POST", `/workspaces/${workspace.id}/archive`, owner);
    await write(confirmed, manager, 409);
    const source = await expect(200, "GET", job + "/results", owner);
    assert.equal(source.results[0].status, "BROKEN");
    await expect(200, "GET", job + "/export?format=xlsx&status=BROKEN", owner);
  });
});

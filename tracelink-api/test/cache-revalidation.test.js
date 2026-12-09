
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { randomBytes, randomUUID } = require("node:crypto");
const { test } = require("node:test");
const { performance } = require("node:perf_hooks");
const express = require("express");

const database = new URL(process.env.DATABASE_URL);
assert.equal(database.hostname, "127.0.0.1");
assert.match(database.pathname, /^\/tracelink_d04_test(?:_[a-z0-9]+)?$/);
process.env.LOG_TO_MONGODB = "false";
const prisma = require("../src/lib/prisma");
const { hashToken } = require("../src/lib/accountSession");
const { normalizeUrl } = require("../src/lib/normalizeUrl");

const queued = [];
let queueDown = false;
let workerUp = true;
require.cache[require.resolve("../src/queue/queue")] = {
  exports: {
    hasScanWorker: async () => workerUp,
    scanQueue: { addBulk: async (tasks) => {
      if (queueDown) throw new Error("Injected queue failure");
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
    email: `${randomUUID()}@example.test`, fullName: "D04 fixture", internalRole, passwordHash: "unused",
    sessions: { create: { tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 3600000) } },
  } });
  return { ...row, token };
}

test("D-04 against disposable PostgreSQL and controlled fixtures", async (t) => {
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
  const operator = await account("OPERATOR");
  const support = await account("SUPPORT");
  const workspace = await prisma.workspace.create({ data: {
    name: "D04 fixtures", createdById: owner.id,
    members: { create: [{ userId: owner.id, role: "OWNER" }, { userId: manager.id, role: "ADMIN" }] },
  } });

  async function request(method, path, actor, body) {
    const headers = actor ? { Authorization: `Bearer ${actor.token}` } : {};
    const response = await http(`http://127.0.0.1:${server.address().port}/api${path}`, { method, headers, body });
    return { status: response.status, json: await response.json() };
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
  const measure = (before) => Object.fromEntries(Object.entries(counts).map(([key, value]) => [key, value - before[key]]));

  await t.test("normalize distinct paths and verify cache, isolation, keyword, criteria and freshness", async () => {
    assert.equal(normalizeUrl("https://EXAMPLE.test/path/#section").normalized, "https://example.test/path/");
    assert.notEqual(normalizeUrl("https://example.test/path").normalized, normalizeUrl("https://example.test/path/").normalized);
    const paths = ["/cache"];
    const original = await upload(paths);
    let before = { ...counts };
    await run((await start(original)).jobId);
    assert.deepEqual(measure(before), { fetch: 1, extract: 1, evaluate: 1 });
    const cache = await prisma.cacheRecord.findUniqueOrThrow({ where: cacheKey(original) });
    before = { ...counts };
    assert.equal((await run((await start(await upload(paths))).jobId)).length, 0);
    assert.deepEqual(measure(before), { fetch: 0, extract: 0, evaluate: 0 });
    assert.deepEqual((await prisma.cacheRecord.findUniqueOrThrow({ where: cacheKey(original) })).expiresAt, cache.expiresAt);
    for (const keyword of ["KEYWORD", "different", "keyword"]) {
      if (keyword === "keyword") {
        const page = await prisma.pageAnalysis.findUniqueOrThrow({ where: { scanResultId: cache.scanResultId } });
        await prisma.aiEvaluation.updateMany({ where: { pageAnalysisId: page.id }, data: { model: "prior-rubric" } });
      }
      const next = await upload(paths, { keyword });
      before = { ...counts };
      assert.equal((await run((await start(next)).jobId)).length, 1);
      assert.deepEqual(measure(before), { fetch: 0, extract: 0, evaluate: 1 });
    }
    before = { ...counts };
    const team = await upload(paths, { workspaceId: workspace.id });
    await run((await start(team)).jobId);
    const another = await upload(paths, { actor: outsider });
    await run((await start(another, outsider)).jobId);
    assert.deepEqual(measure(before), { fetch: 2, extract: 2, evaluate: 2 });
    await expire(team);
    before = { ...counts };
    await run((await start(team)).jobId);
    assert.deepEqual(measure(before), { fetch: 1, extract: 1, evaluate: 1 });
  });

  await t.test("admin and SEO scope, selected stale and transient rows, completion and history", async () => {
    const batch = await upload(["/fresh", "/stale", "/denied?status=403", "/busy?status=503"], { workspaceId: workspace.id });
    const { jobId } = await start(batch);
    const transient = queued.find(({ data }) => data.jobId === jobId && data.urlId === batch.urls[3].id);
    await assert.rejects(processScanTask({ ...transient, attemptsMade: 0 }), /Temporary URL check failure/);
    await run(jobId);
    await expect(409, "POST", `/jobs/${jobId}/retry`, manager);
    const path = `/jobs/${jobId}/revalidate`;
    const internal = "/admin" + path;
    await expect(401, "POST", internal);
    for (const role of [owner, operator, support]) await expect(403, "POST", internal, role);
    await expect(403, "POST", path, admin);
    await expect(404, "POST", path, outsider);
    const old = await prisma.scanResult.findMany({ where: { scanJobId: jobId }, orderBy: { id: "asc" } });
    const review = await expect(201, "POST", `/results/${old[1].id}/reviews`, manager,
      new Blob([JSON.stringify({ decision: "CONFIRMED", reason: "Historical review" })],
        { type: "application/json" }));
    assert.ok(review);
    await expire(batch, 1);
    const preview = await expect(200, "GET", `/admin/jobs/${jobId}/revalidation`, admin);
    assert.deepEqual(preview.eligibleUrlIds, [batch.urls[1].id, batch.urls[3].id]);
    assert.deepEqual(preview.freshUrlIds, [batch.urls[0].id]);
    assert.equal(preview.excludedUrlCount, 1);
    await expect(404, "GET", `/jobs/${jobId}/revalidation`, outsider);
    const replies = await Promise.all([request("POST", path, manager), request("POST", internal, admin)]);
    assert.deepEqual(replies.map((reply) => reply.status).sort(), [200, 202]);
    const [child] = replies.map((reply) => reply.json.jobId);
    assert.equal(child, replies[1].json.jobId);
    await expect(409, "POST", `/batches/${batch.id}/scan`, manager);
    const sameScope = await upload(["/stale"], { workspaceId: workspace.id });
    await expect(409, "POST", `/batches/${sameScope.id}/scan`, manager);
    const differentScope = await upload(["/stale"]);
    await run((await start(differentScope)).jobId);
    const selected = await run(child);
    assert.deepEqual(selected.map(({ data }) => data.urlId), [batch.urls[1].id, batch.urls[3].id]);
    const beforeRedelivery = { ...counts };
    await processScanTask({ ...selected[0], attemptsMade: 2 });
    assert.deepEqual(measure(beforeRedelivery), { fetch: 0, extract: 0, evaluate: 0 });
    assert.equal((await expect(200, "GET", `/jobs/${child}/results`, owner)).results[0].status, "NOT_SELECTED");
    assert.deepEqual(await prisma.scanResult.findMany({ where: { scanJobId: jobId }, orderBy: { id: "asc" } }), old);
    assert.equal(await prisma.manualReview.count({ where: { scanResultId: old[1].id } }), 1);
    await expect(200, "POST", `/workspaces/${workspace.id}/archive`, owner);
    await expect(409, "POST", `/admin/jobs/${child}/revalidate`, admin);
    await expect(409, "POST", `/jobs/${child}/revalidate`, owner);
    await expect(200, "GET", `/jobs/${child}/results`, owner);
  });

  await t.test("individual refresh accepts only eligible rows from the source", async () => {
    const batch = await upload(["/individual-fresh", "/individual-stale", "/individual-stale-two"]);
    const { jobId } = await start(batch);
    await run(jobId);
    const stale = await prisma.cacheRecord.findUniqueOrThrow({ where: cacheKey(batch, 1) });
    await expect(200, "POST", "/cache/stale", owner,
      new Blob([JSON.stringify({ recordIds: [stale.id] })], { type: "application/json" }));
    await expire(batch, 2);
    const path = `/jobs/${jobId}/revalidate`;
    const body = (urlId) => new Blob([JSON.stringify({ urlId })], { type: "application/json" });
    await expect(409, "POST", path, owner, body(batch.urls[0].id));
    await expect(404, "POST", path, owner, body(2147483647));
    const child = await expect(202, "POST", path, owner, body(batch.urls[1].id));
    assert.equal(child.totalUrls, 1);
    assert.equal((await expect(200, "POST", path, owner, body(batch.urls[1].id))).jobId, child.jobId);
    await expect(409, "POST", path, owner, body(batch.urls[2].id));
    assert.deepEqual((await run(child.jobId)).map(({ data }) => data.urlId), [batch.urls[1].id]);
  });

  await t.test("retry failed submissions, all-fresh exclusion, queue and worker errors, bounded lineage", async () => {
    const fresh = await upload(["/fresh-only"]);
    const { jobId } = await start(fresh);
    await run(jobId);
    await expect(409, "POST", `/jobs/${jobId}/revalidate`, owner);
    const batch = await upload(["/missing"]);
    queueDown = true;
    const failed = await expect(503, "POST", `/batches/${batch.id}/scan`, owner);
    queueDown = false;
    workerUp = false;
    const retry = await expect(503, "POST", `/admin/jobs/${failed.jobId}/retry`, admin);
    assert.match(retry.error, /worker/i);
    await expect(200, "GET", `/jobs/${retry.jobId}`, owner);
    await expect(404, "GET", `/jobs/${retry.jobId}`, outsider);
    workerUp = true;
    queueDown = true;
    const next = await expect(503, "POST", `/admin/jobs/${retry.jobId}/retry`, admin);
    const last = await expect(503, "POST", `/jobs/${next.jobId}/retry`, owner);
    queueDown = false;
    const capped = await expect(409, "POST", `/admin/jobs/${last.jobId}/retry`, admin);
    assert.match(capped.error, /limit/);
  });

  await t.test("repeatable cache and selective processing benchmark", async () => {
    for (let repeat = 0; repeat < 4; repeat++) {
      const paths = Array.from({ length: 20 }, (_, i) => `/bench-${randomPrefix}-${repeat}-${i}`);
      const batch = await upload(paths);
      let before = { ...counts };
      let clock = performance.now();
      const full = await start(batch);
      await run(full.jobId);
      const cold = { ...measure(before), ms: +(performance.now() - clock).toFixed(1) };
      before = { ...counts };
      clock = performance.now();
      await run((await start(batch)).jobId);
      const warm = { ...measure(before), ms: +(performance.now() - clock).toFixed(1) };
      for (const index of [3, 7, 11, 15]) await expire(batch, index);
      before = { ...counts };
      clock = performance.now();
      const child = await expect(202, "POST", `/jobs/${full.jobId}/revalidate`, owner);
      await run(child.jobId);
      const selective = { ...measure(before), ms: +(performance.now() - clock).toFixed(1) };
      for (const stage of ["fetch", "extract", "evaluate"]) {
        assert.equal(cold[stage], 20);
        assert.equal(warm[stage], 0);
        assert.equal(selective[stage], 4);
      }
      console.log("D04_BENCH", JSON.stringify({ repeat, cold, warm, selective }));
    }
  });
});
const randomPrefix = randomUUID();

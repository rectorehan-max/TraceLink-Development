const assert = require("node:assert/strict");
const { once } = require("node:events");
const { readFileSync } = require("node:fs");
const { randomBytes } = require("node:crypto");
const { test } = require("node:test");
const { setTimeout: delay } = require("node:timers/promises");
const express = require("express");
const prisma = require("../../tracelink-api/src/lib/prisma");
const { hashToken } = require("../../tracelink-api/src/lib/accountSession");
const { aiTokens } = require("../../tracelink-api/src/lib/jobRows");
const { findReusable, refreshCacheRecord, fingerprintOf } = require("../../tracelink-api/src/lib/scanCache");

const database = new URL(process.env.DATABASE_URL);
assert.equal(database.hostname, "127.0.0.1");
assert.match(database.pathname, /^\/tracelink_d10_test_[0-9]+$/);
const mockQueue = require.resolve("../../tracelink-api/src/queue/queue");
require.cache[mockQueue] = { exports: {} };

async function account(name, internalRole = "USER") {
  const token = randomBytes(32).toString("base64url");
  const { id } = await prisma.user.create({ data: {
    email: name + "@example.test", fullName: name, internalRole, passwordHash: "unused fixture",
    sessions: { create: { tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 3600000) } },
  } });
  return { id, token };
}

const tally = (values) => {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return Object.fromEntries(counts);
};

function fromResults(data) {
  const checked = data.results.filter((row) => row.checkedAt && row.inputStatus === "VALID" &&
    !["PENDING", "NOT_SELECTED"].includes(row.originalStatus));
  return {
    jobId: data.jobId, status: data.status,
    coverage: {
      uploadedRows: data.results.length, eligibleRows: data.summary.validCount, selectedRows: data.totalUrls,
      checkedRows: checked.length, analyzedRows: checked.filter((r) => r.analysisStatus !== null).length,
      evaluationCompletedRows: checked.filter((r) => r.ai?.evaluationStatus === "COMPLETED").length,
    },
    originalStatuses: tally(checked.map((r) => r.originalStatus)),
    effectiveStatuses: tally(checked.map((r) => r.effectiveStatus)),
    originalFailureTypes: tally(checked.map((r) => r.failureType).filter(Boolean)),
    findings: tally(checked.flatMap((r) => r.findings)),
    evaluations: tally(checked.flatMap((r) => aiTokens(r.ai))),
  };
}

async function seedBatch(owner, count, workspaceId) {
  const batch = await prisma.urlBatch.create({ data: {
    uploadedByUserId: owner.id, workspaceId, batchName: "D10 fixture",
    sourceFileType: "CSV", sourceFilename: "fixture.csv", totalRows: count,
    validCount: count - 2, invalidCount: 1, duplicateCount: 1,
  } });
  const urls = await prisma.url.createManyAndReturn({ data: Array.from({ length: count }, (_, i) => ({
    urlBatchId: batch.id, sourceRowNumber: i + 1, originalUrl: "https://example.test/" + i,
    inputStatus: i === 0 ? "INVALID" : i === 1 ? "DUPLICATE" : "VALID", isProcessable: i >= 2,
  })) });
  return { batch, urls: urls.sort((a, b) => a.sourceRowNumber - b.sourceRowNumber) };
}

async function seedJob(owner, { batch, urls }, index, density, parent) {
  const selected = parent ? urls.slice(2, 9) : urls.slice(2);
  const job = await prisma.scanJob.create({ data: {
    urlBatchId: batch.id, initiatedByUserId: owner.id, totalUrls: selected.length,
    scanStatus: parent ? "FAILED" : "COMPLETED",
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, index)),
    ...(parent && { selectedUrlIds: selected.map((url) => url.id), retryOfJobId: parent.id, revalidationDepth: 1 }),
  } });
  const withEvidence = parent ? urls.slice(0, 8).concat(urls[10]) : selected;
  const results = await prisma.scanResult.createManyAndReturn({ data: withEvidence.map(({ id }, i) => ({
    scanJobId: job.id, urlId: id, checkedAt: parent && i === 3 ? null : new Date(),
    technicalStatus: parent && i === 5 ? null : [null, "OPERATIONAL", "HTTP_ERROR", "OPERATIONAL"][i % 4],
    failureType: i % 4 === 2 ? "HTTP_ERROR" : null,
    finalUrl: "https://example.test/" + id,
  })) });
  const analyses = await prisma.pageAnalysis.createManyAndReturn({ data: results.filter((_, i) => i % 4 !== 2).map((r, i) => ({
    scanResultId: r.id, analysisStatus: ["COMPLETED", "INSUFFICIENT_CONTENT", "FAILED"][i % 3],
    title: i % 3 ? "" : "Fixture title", metaDescription: i % 3 === 2 ? "" : "Fixture description",
    headings: { counts: { h1: i % 3 }, h1: ["Fixture"] }, textExcerpt: "Fixture evidence. ".repeat(85),
  })) });
  await prisma.aiEvaluation.createMany({ data: analyses.filter((_, i) => i % 4 < 2).map((a, i) => ({
    pageAnalysisId: a.id, targetKeyword: "fixture", evaluationStatus: i % 3 ? "COMPLETED" : "FAILED",
    provider: "mock", model: "fixture", relevance: i % 3 ? "RELEVANT" : null, quality: i % 3 ? "FAIR" : null,
    keywordAlignment: i % 3 ? "PARTIAL" : null, spamSignals: i % 3 ? "ABSENT" : null,
  })) });
  const overrides = [];
  const confirmations = [];
  for (const [i, r] of results.entries()) {
    if (!r.checkedAt || !r.technicalStatus || (density === "sparse" && i % 30)) continue;
    overrides.push({
      scanResultId: r.id, reviewerId: owner.id, decision: "OVERRIDDEN",
      overrideStatus: "ACCESS_BLOCKED", reason: "fixture override", createdAt: new Date("2026-02-02"),
    });
    if (i % 2) confirmations.push({
      scanResultId: r.id, reviewerId: owner.id, decision: "CONFIRMED",
      reason: "later ID earlier date", createdAt: new Date("2026-02-01"),
    });
  }
  if (overrides.length) await prisma.manualReview.createMany({ data: overrides });
  if (confirmations.length) await prisma.manualReview.createMany({ data: confirmations });
  if (parent) {
    // The latest row for a URL suppresses its older checked observation.
    await prisma.scanResult.create({ data: { scanJobId: job.id, urlId: urls[4].id, technicalStatus: "PENDING" } });
  }
  return job;
}

test("D-10 scoped cohort parity, permissions and loopback benchmark", async (t) => {
  const app = express();
  app.use("/api", require("../../tracelink-api/src/routes/scan"));
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  });
  await once(server, "listening");
  const [owner, member, outsider, admin, smallActor, largeActor] = await Promise.all([
    account("owner"), account("member"), account("outsider"), account("admin", "ADMIN"),
    account("small"), account("large"),
  ]);
  async function call(path, actor, status = 200) {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api" + path, {
      headers: actor ? { Authorization: "Bearer " + actor.token } : {},
    });
    const body = await response.text();
    assert.equal(response.status, status, body.slice(0, 600));
    return { data: JSON.parse(body), bytes: Buffer.byteLength(body) };
  }
  const cohort = (ids, actor, status) => call("/jobs/analytics?jobIds=" + ids.join(","), actor, status);
  const { id: workspaceId } = await prisma.workspace.create({ data: {
    name: "D10 archived fixture", createdById: owner.id, status: "ARCHIVED", archivedAt: new Date(),
    members: { create: [{ userId: owner.id, role: "OWNER" }, { userId: member.id, role: "MEMBER" }] },
  } });
  const batch = await seedBatch(owner, 18, workspaceId);
  const parent = await seedJob(owner, batch, 0, "dense");
  const child = await seedJob(owner, batch, 1, "dense", parent);
  const hidden = await seedJob(outsider, await seedBatch(outsider, 5), 0, "sparse");
  await t.test("scope and archive, sparse coverage, latest identities, invalid and missing IDs", async () => {
    const ids = [child.id, hidden.id, parent.id, 2147483647];
    const { data } = await cohort(ids, member);
    assert.deepEqual(data.unavailableJobIds, [hidden.id, 2147483647]);
    assert.deepEqual(data.jobs.map((job) => job.jobId), [child.id, parent.id]);
    for (const { partial, ...actual } of data.jobs) {
      const expected = await call("/jobs/" + actual.jobId + "/analytics", member);
      assert.deepEqual(actual, expected.data);
      assert.equal(partial, actual.jobId === child.id);
    }
    assert.ok(data.jobs[0].originalStatuses.UNKNOWN);
    assert.equal((await cohort([parent.id], outsider)).data.jobs.length, 0);
    await cohort([parent.id], admin, 403);
    await cohort([parent.id], null, 401);
    await cohort([parent.id, parent.id], owner, 400);
    await cohort(Array.from({ length: 16 }, (_, i) => i + 1), owner, 400);
    await cohort([2147483648], owner, 400);
    await cohort([], owner, 400);
    await prisma.workspaceMember.delete({ where: { workspaceId_userId: { workspaceId, userId: member.id } } });
    assert.deepEqual((await cohort([parent.id], member)).data.unavailableJobIds, [parent.id]);
  });

  await t.test("compare full results, D-08 and D-10 over matched cohorts", async () => {
    for (const [actor, size, density] of [[smallActor, 25, "sparse"], [largeActor, 250, "dense"]]) {
      const benchBatch = await seedBatch(actor, size);
      for (let i = 0; i < 17; i++) await seedJob(actor, benchBatch, i, density);
      if (size === 25) {
        await prisma.scanJob.createMany({ data: Array.from({ length: 86 }, () => ({
          urlBatchId: benchBatch.batch.id, initiatedByUserId: actor.id, totalUrls: 23,
          scanStatus: "QUEUED", createdAt: new Date("2026-03-01"),
        })) });
      }
      const jobs = await call("/jobs?page=1&pageSize=100", actor);
      assert.equal(jobs.data.total, size === 25 ? 103 : 17);
      const ids = jobs.data.jobs.filter((job) => job.status === "COMPLETED").slice(0, 15).map((job) => job.jobId);
      assert.equal(ids.length, size === 25 ? 14 : 15);
      const modes = ["full", "per-job", "cohort"];
      async function load(mode) {
        const start = performance.now();
        const list = await call("/jobs?page=1&pageSize=100", actor);
        const sample = list.data.jobs.filter((j) => j.status === "COMPLETED").slice(0, 15).map((j) => j.jobId);
        const responses = mode === "cohort" ? [await cohort(sample, actor)] : await Promise.all(sample.map((id) =>
          call("/jobs/" + id + (mode === "full" ? "/results" : "/analytics"), actor)));
        const elapsed = performance.now() - start;
        let canonical;
        if (mode === "cohort") {
          assert.deepEqual(responses[0].data.unavailableJobIds, []);
          canonical = responses[0].data.jobs.map(({ partial, ...job }) => {
            assert.equal(partial, false);
            return job;
          });
        } else {
          canonical = responses.map(({ data }) => mode === "full" ? fromResults(data) : data);
        }
        return { canonical, elapsed, bytes: list.bytes + responses.reduce((n, res) => n + res.bytes, 0), requests: 1 + responses.length };
      }
      const expected = (await load("per-job")).canonical;
      for (const mode of modes) assert.deepEqual((await load(mode)).canonical, expected);
      const pgLog = process.env.TRACELINK_D10_PG_LOG;
      for (const concurrency of [1, 3]) {
        for (let round = 0; round < 5; round++) {
          for (let offset = 0; offset < modes.length; offset++) {
            const mode = modes[(offset + round) % modes.length];
            const before = pgLog ? readFileSync(pgLog).length : 0;
            const loads = await Promise.all(Array.from({ length: concurrency }, () => load(mode)));
            const log = pgLog ? readFileSync(pgLog).subarray(before).toString() : "";
            const durations = [...log.matchAll(/duration: ([0-9.]+) ms/g)].map((match) => Number(match[1]));
            for (const value of loads) assert.deepEqual(value.canonical, expected);
            console.log("BENCH " + JSON.stringify({
              size, density, jobs: ids.length, checked: expected.reduce((n, j) => n + j.coverage.checkedRows, 0),
              concurrency, round: round + 1, mode, requestsPerLoad: loads[0].requests,
              bytesPerLoad: loads[0].bytes, elapsedMs: loads.map((l) => +l.elapsed.toFixed(2)),
              databaseMsTotal: durations.length ? +durations.reduce((n, ms) => n + ms, 0).toFixed(3) : null,
              databaseLogEntries: durations.length,
            }));
          }
        }
      }
    }
  });

  await t.test("shared lifecycle lock serializes independent callbacks", async () => {
    const { lifecycleTransaction } = require("../../tracelink-api/src/lib/accountLifecycle");
    for (let round = 0; round < 5; round++) {
      const launch = performance.now();
      const starts = await Promise.all([1, 2, 3].map(() => lifecycleTransaction(async () => {
        const entered = performance.now() - launch;
        await delay(30);
        return entered;
      })));
      const ordered = starts.toSorted((a, b) => a - b);
      assert.ok(ordered[2] - ordered[0] >= 50);
      console.log("LOCK " + JSON.stringify({ round: round + 1, enteredMs: ordered.map((ms) => +ms.toFixed(2)) }));
    }
  });
});

test("cache freshness boundary with controlled time and the real cache predicates", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-01-01T00:00:00Z") });
  const original = process.env.CACHE_FRESHNESS_HOURS;
  t.after(() => {
    if (original === undefined) delete process.env.CACHE_FRESHNESS_HOURS;
    else process.env.CACHE_FRESHNESS_HOURS = original;
  });
  const normalizedUrl = "https://example.test/clock";
  const batch = { uploadedByUserId: 1, urls: [{ normalizedUrl }] };
  const start = Date.now();
  for (const [hours, expected] of [["0.08333333333333333", [1, 0, 0, 0]], [undefined, [1, 1, 1, 0]]]) {
    if (hours === undefined) delete process.env.CACHE_FRESHNESS_HOURS;
    else process.env.CACHE_FRESHNESS_HOURS = hours;
    t.mock.timers.setTime(start);
    let record;
    const db = {
      urlBatch: { findUnique: async () => batch },
      url: { findUnique: async () => ({ normalizedUrl }) },
      cacheRecord: {
        upsert: async ({ create }) => { record = create; },
        findMany: async ({ where }) => {
          assert.equal(where.scopeKey, record.scopeKey);
          assert.equal(where.cacheStatus, "FRESH");
          assert.equal(where.scanResult.technicalStatus, "OPERATIONAL");
          assert.deepEqual(where.urlFingerprint.in, [fingerprintOf(normalizedUrl)]);
          return record.expiresAt > where.expiresAt.gt ? [{ ...record, scanResult: {
            technicalStatus: "OPERATIONAL", contentType: "application/pdf", pageAnalysis: null,
          } }] : [];
        },
      },
    };
    await refreshCacheRecord(db, 1, 1, { id: 1, technicalStatus: "OPERATIONAL", checkedAt: new Date() });
    const observed = [];
    for (const offset of [299999, 300000, 3600000, 604800000]) {
      t.mock.timers.setTime(start + offset);
      observed.push((await findReusable(batch, db)).reusable.length);
    }
    assert.deepEqual(observed, expected);
    console.log("CACHE " + JSON.stringify({ hours: hours ?? "default", expiryMs: +record.expiresAt - start, observed }));
  }
});

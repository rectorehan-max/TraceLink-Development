// Author: Amiel Chavez
// Created date: 20261122
// Modified by: Rehan Recto
// Modified date: 20261203
const { createHash } = require("node:crypto");
const prisma = require("./prisma");
const { EVALUATOR, isEvaluable } = require("./evaluatePage");

const isHtml = (contentType) => /text\/html|application\/xhtml\+xml/i.test(contentType || "");

// <---- Cache Rules START ---->
// A link is fresh for CACHE_FRESHNESS_HOURS after its last real check (default
// one week). The cache is private to a scope: a workspace, or one person for
// personal scans. Only working (OPERATIONAL) results are ever reused.
const HOUR_MS = 60 * 60 * 1000;

function freshnessHours() {
  const hours = Number(process.env.CACHE_FRESHNESS_HOURS);
  return Number.isFinite(hours) && hours > 0 ? hours : 168;
}

const fingerprintOf = (normalizedUrl) => createHash("sha256").update(normalizedUrl).digest("hex");

// Which cache a batch reads from and writes to.
function scopeOf(batch) {
  return batch.workspaceId === null || batch.workspaceId === undefined
    ? { scopeKey: `u:${batch.uploadedByUserId}`, workspaceId: null, ownerUserId: batch.uploadedByUserId }
    : { scopeKey: `w:${batch.workspaceId}`, workspaceId: batch.workspaceId, ownerUserId: null };
}

const sameKeyword = (a, b) => String(a ?? "").trim() === String(b ?? "").trim();

// A stored evaluation is reused only when it finished, is for the same keyword
// and came from the same evaluator. Otherwise the AI step runs again.
function canReuseEvaluation(evaluation, targetKeyword) {
  return Boolean(
    evaluation &&
      evaluation.evaluationStatus === "COMPLETED" &&
      evaluation.provider === EVALUATOR.provider &&
      evaluation.model === EVALUATOR.model &&
      sameKeyword(evaluation.targetKeyword, targetKeyword)
  );
}
// <---- Cache Rules END ---->

// <---- Cache Lookup START ---->
const REUSE_SELECT = {
  id: true,
  urlFingerprint: true,
  normalizedUrl: true,
  scanResult: {
    select: {
      technicalStatus: true,
      httpStatusCode: true,
      finalUrl: true,
      redirectCount: true,
      contentType: true,
      pageAnalysis: {
        select: {
          analysisStatus: true,
          title: true,
          metaDescription: true,
          headings: true,
          linkCount: true,
          formCount: true,
          textExcerpt: true,
          contentFingerprint: true,
          aiEvaluation: {
            select: {
              targetKeyword: true,
              evaluationStatus: true,
              provider: true,
              model: true,
              relevance: true,
              quality: true,
              keywordAlignment: true,
              spamSignals: true,
              explanation: true,
              recommendation: true,
            },
          },
        },
      },
    },
  },
};

// Fresh records for these links in one scope, keyed by URL fingerprint.
async function findFreshRecords(scope, fingerprints, db) {
  if (!fingerprints.length) return new Map();
  const records = await db.cacheRecord.findMany({
    where: {
      scopeKey: scope.scopeKey,
      urlFingerprint: { in: fingerprints },
      cacheStatus: "FRESH",
      expiresAt: { gt: new Date() },
      scanResult: { technicalStatus: "OPERATIONAL" },
    },
    select: REUSE_SELECT,
  });
  return new Map(records.map((record) => [record.urlFingerprint, record]));
}

// Turns a cache record into the same shape the worker saves after a real check.
// Returns null when the stored result is incomplete and must be checked again.
// `needsEvaluation` is true when the page and technical result can be reused
// but the AI step must run (a new keyword, or no usable stored evaluation).
function buildCachedOutcome(record, targetKeyword) {
  const { pageAnalysis, ...technical } = record.scanResult;
  if (isHtml(technical.contentType) && !pageAnalysis) return null;
  if (pageAnalysis && !["COMPLETED", "INSUFFICIENT_CONTENT"].includes(pageAnalysis.analysisStatus)) return null;

  let page;
  let needsEvaluation = false;
  if (pageAnalysis) {
    const { aiEvaluation, ...analysis } = pageAnalysis;
    if (analysis.headings === null) delete analysis.headings;
    page = { create: analysis };
    if (isEvaluable(analysis, targetKeyword)) {
      if (canReuseEvaluation(aiEvaluation, targetKeyword)) page.create.aiEvaluation = { create: aiEvaluation };
      else needsEvaluation = true;
    }
  }
  return { outcome: { ...technical, cacheHit: true, ...(page ? { pageAnalysis: page } : {}) }, needsEvaluation };
}

// Used by the API when a scan is submitted. `reusable` links can be saved
// straight away without the worker; `pending` links still go to the queue.
async function findReusable(batch, db = prisma) {
  const scope = scopeOf(batch);
  const fingerprints = batch.urls.map((url) => fingerprintOf(url.normalizedUrl));
  const records = await findFreshRecords(scope, fingerprints, db);

  const reusable = [];
  const pending = [];
  batch.urls.forEach((url, index) => {
    const record = records.get(fingerprints[index]);
    const built = record?.normalizedUrl === url.normalizedUrl ? buildCachedOutcome(record, batch.targetKeyword) : null;
    if (built && !built.needsEvaluation) reusable.push({ url, outcome: built.outcome });
    else pending.push(url);
  });
  return { reusable, pending };
}

// Used by the worker as a safety net, and for links that only need a new AI
// evaluation. D-04 jobs may reuse work that became fresh after selection.
async function loadCachedOutcome(jobId, normalizedUrl, targetKeyword) {
  const job = await prisma.scanJob.findUnique({
    where: { id: jobId },
    select: { retryOfJobId: true, revalidationDepth: true, batch: { select: { workspaceId: true, uploadedByUserId: true } } },
  });
  if (!job || (job.retryOfJobId !== null && !job.revalidationDepth)) return null;

  const fingerprint = fingerprintOf(normalizedUrl);
  const records = await findFreshRecords(scopeOf(job.batch), [fingerprint], prisma);
  const record = records.get(fingerprint);
  return record?.normalizedUrl === normalizedUrl ? buildCachedOutcome(record, targetKeyword) : null;
}
// <---- Cache Lookup END ---->

// <---- Cache Record Writing START ---->
// Called inside the transaction that saves a scan result. A real check of a
// working page makes the link fresh again. A real check that failed means the
// old "working" result is no longer true, so it goes stale. Reused results and
// worker crashes never change a record, so reuse cannot extend freshness.
async function refreshCacheRecord(tx, urlBatchId, urlId, result) {
  if (result.cacheHit || result.technicalStatus === "WORKER_TASK_FAILED") return;

  const [batch, url] = await Promise.all([
    tx.urlBatch.findUnique({
      where: { id: urlBatchId },
      select: { workspaceId: true, uploadedByUserId: true, workspace: { select: { status: true } } },
    }),
    tx.url.findUnique({ where: { id: urlId }, select: { normalizedUrl: true } }),
  ]);
  if (!batch || !url?.normalizedUrl) return;
  // Legacy jobs accepted before D-03 can still finish in an archived workspace.
  if (batch.workspace && batch.workspace.status !== "ACTIVE") return;

  const scope = scopeOf(batch);
  const urlFingerprint = fingerprintOf(url.normalizedUrl);

  if (result.technicalStatus !== "OPERATIONAL") {
    await tx.cacheRecord.updateMany({
      where: { scopeKey: scope.scopeKey, urlFingerprint, cacheStatus: "FRESH" },
      data: { cacheStatus: "STALE", staleReason: "LATER_CHECK_FAILED", markedStaleAt: new Date() },
    });
    return;
  }

  const checkedAt = result.checkedAt ?? new Date();
  const data = {
    scanResultId: result.id,
    normalizedUrl: url.normalizedUrl,
    cacheStatus: "FRESH",
    checkedAt,
    expiresAt: new Date(checkedAt.getTime() + freshnessHours() * HOUR_MS),
    staleReason: null,
    markedStaleById: null,
    markedStaleAt: null,
  };
  await tx.cacheRecord.upsert({
    where: { scopeKey_urlFingerprint: { scopeKey: scope.scopeKey, urlFingerprint } },
    create: { ...scope, urlFingerprint, ...data },
    update: data,
  });
}
// <---- Cache Record Writing END ---->

module.exports = {
  buildCachedOutcome,
  fingerprintOf,
  findReusable,
  freshnessHours,
  isHtml,
  loadCachedOutcome,
  refreshCacheRecord,
  scopeOf,
};

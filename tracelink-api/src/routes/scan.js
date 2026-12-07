const express = require("express");
const prisma = require("../lib/prisma");
const { scanQueue } = require("../queue/queue");
const { failQueueSubmission, recordScanOutcome } = require("../lib/scanOutcomes");
const { findReusable, fingerprintOf } = require("../lib/scanCache");
const { requireAccount, requireInternalRole } = require("../lib/accountSession");
const { getJobRows, parseFilters } = require("../lib/jobRows");
const { buildCsv, buildXlsx } = require("../lib/buildExport");
const { logEvent } = require("../lib/logger");

const router = express.Router();

// <---- Personal and Workspace Scan Access START ---->
// Modified by: Amiel Chavez
// Modified date: 20261122
function workspaceBatchAccess(userId) {
  return { workspace: { members: { some: { userId } } } };
}

function accessibleJobWhere(userId) {
  return {
    OR: [
      { initiatedByUserId: userId, batch: { workspaceId: null, uploadedByUserId: userId } },
      { batch: workspaceBatchAccess(userId) },
    ],
  };
}

async function requireAccessibleJob(req, res, next) {
  const jobId = Number(req.params.jobId);
  if (!Number.isInteger(jobId) || jobId < 1 || jobId > 2147483647) {
    return res.status(400).json({ error: "Invalid job ID" });
  }

  const userId = res.locals.account.id;
  const job = await prisma.scanJob.findFirst({
    where: {
      id: jobId,
      ...accessibleJobWhere(userId),
    },
  });
  if (!job) return res.status(404).json({ error: "Job not found" });
  res.locals.scanJob = job;
  return next();
}
// <---- Personal and Workspace Scan Access END ---->

// <---- Scan Submission and Retry START ---->
// Modified by: Amiel Chavez
// Modified date: 20261122
async function createProcessingJob(tx, batch, userId, retryOfJobId) {
  await tx.urlBatch.update({
    where: { id: batch.id },
    data: { batchStatus: "PROCESSING" },
  });
  return tx.scanJob.create({
    data: {
      urlBatchId: batch.id,
      initiatedByUserId: userId,
      retryOfJobId,
      totalUrls: batch.urls.length,
      scanStatus: "PROCESSING",
      startedAt: new Date(),
    },
  });
}

function describeSubmission(job) {
  return {
    jobId: job.id,
    batchId: job.urlBatchId,
    totalUrls: job.totalUrls,
    status: job.scanStatus,
    ...(job.retryOfJobId ? { retryOfJobId: job.retryOfJobId } : {}),
  };
}

// Fresh links in this scope are saved straight from the cache, with no worker
// task. Anything that cannot be saved here (a stale link, a new keyword that
// needs the AI step, or any error) stays in `pending` for the queue.
async function reuseFreshResults(job, batch, correlationId) {
  let plan;
  try {
    plan = await findReusable(batch);
  } catch (error) {
    console.error("Could not look up fresh results:", error.message);
    return { pending: batch.urls, reusedCount: 0 };
  }

  const pending = [...plan.pending];
  let reusedCount = 0;
  for (const { url, outcome } of plan.reusable) {
    try {
      await recordScanOutcome(job.id, url.id, outcome);
      reusedCount += 1;
      logEvent("processing_events", {
        event_type: "CACHE_HIT",
        scan_job_id: job.id,
        url_id: url.id,
        url_fingerprint: fingerprintOf(url.normalizedUrl),
        worker_id: "api",
        status: "COMPLETED",
        metadata: { source: "submit", technical_status: outcome.technicalStatus, correlation_id: correlationId },
      });
    } catch (error) {
      console.error(`Could not reuse the fresh result for URL ${url.id}:`, error.message);
      pending.push(url);
    }
  }
  return { pending, reusedCount };
}

async function submitScan(job, batch, res) {
  const correlationId = res.locals.correlationId;
  // Retries always check the pages again.
  const { pending, reusedCount } = job.retryOfJobId
    ? { pending: batch.urls, reusedCount: 0 }
    : await reuseFreshResults(job, batch, correlationId);
  try {
    if (pending.length) {
      await scanQueue.addBulk(
        pending.map((url) => ({
          name: "validate-url",
          opts: { attempts: 3, backoff: { type: "transient-url" } },
          data: { jobId: job.id, urlId: url.id, url: url.normalizedUrl, targetKeyword: batch.targetKeyword, correlationId },
        }))
      );
    }
  } catch (error) {

    await failQueueSubmission(job.id);
    logEvent("processing_events", {
      event_type: "SCAN_JOB_QUEUE_FAILED",
      scan_job_id: job.id,
      status: "FAILED",
      failure_type: "QUEUE_SUBMISSION_FAILED",
      failure_message: error?.message,
      metadata: { total_urls: batch.urls.length, correlation_id: correlationId },
    });
    logEvent("system_events", {
      event_type: "SERVICE_ERROR",
      severity: "ERROR",
      source_service: "api",
      action: "PROCESS_URL_BATCH",
      status: "FAILURE",
      correlation_id: correlationId,
      actor_user_id: res.locals.account?.id,
      scan_job_id: job.id,
      message: `Could not submit the scan to the queue: ${error?.message ?? "unknown error"}`,
    });
    return res.status(503).json({ error: "Could not submit the scan to the queue", jobId: job.id });
  }
  logEvent("processing_events", {
    event_type: job.retryOfJobId ? "SCAN_JOB_RETRY_QUEUED" : "SCAN_JOB_QUEUED",
    scan_job_id: job.id,
    status: "QUEUED",
    metadata: {
      total_urls: batch.urls.length,
      batch_id: batch.id,
      retry_of_job_id: job.retryOfJobId ?? undefined,
      correlation_id: correlationId,
      has_target_keyword: Boolean(batch.targetKeyword),
    },
  });
  return res.status(202).json(describeSubmission(job));
}

// POST /api/batches/:batchId/scan
router.post("/batches/:batchId/scan", requireAccount, async (req, res) => {
  const batchId = Number(req.params.batchId);
  if (!Number.isInteger(batchId) || batchId < 1 || batchId > 2147483647) {
    return res.status(400).json({ error: "Invalid batch ID" });
  }

  const userId = res.locals.account.id;
  const batch = await prisma.urlBatch.findFirst({
    where: {
      id: batchId,
      OR: [{ workspaceId: null, uploadedByUserId: userId }, workspaceBatchAccess(userId)],
    },
    include: { urls: { where: { isProcessable: true } }, workspace: { select: { status: true } } },
  });
  if (!batch) return res.status(404).json({ error: "Batch not found" });
  // SRS FR-2.6: an archived workspace is read-only (added 20261207).
  if (batch.workspace?.status === "ARCHIVED") {
    return res.status(409).json({ error: "This workspace is archived and read-only. Restore it to scan." });
  }
  if (!batch.urls.length) return res.status(400).json({ error: "No eligible URLs to scan in this batch" });

  const job = await prisma.$transaction((tx) => createProcessingJob(tx, batch, userId));
  return submitScan(job, batch, res);
});

router.post("/jobs/:jobId/retry", requireAccount, requireAccessibleJob, async (_req, res) => {
  const source = res.locals.scanJob;
  const userId = res.locals.account.id;
  if (source.scanStatus !== "FAILED") return res.status(409).json({ error: "Only failed scans can be retried" });
  const sourceBatch = await prisma.urlBatch.findUnique({
    where: { id: source.urlBatchId },
    select: { workspace: { select: { status: true } } },
  });
  if (sourceBatch?.workspace?.status === "ARCHIVED") {
    return res.status(409).json({ error: "This workspace is archived and read-only. Restore it to retry." });
  }

  const retry = await prisma.$transaction(async (tx) => {
    // Serialize duplicate requests with job creation and completion for this batch.
    await tx.$queryRaw`SELECT url_batch_id FROM url_batch WHERE url_batch_id = ${source.urlBatchId} FOR UPDATE`;
    const current = await tx.scanJob.findFirst({
      where: { id: source.id, ...accessibleJobWhere(userId) },
      include: { retryJob: true, batch: { include: { urls: { where: { isProcessable: true } } } } },
    });
    if (!current) return { error: "missing" };
    if (current.retryJob) return { existing: current.retryJob };
    if (!current.batch.urls.length) return { error: "empty" };
    const job = await createProcessingJob(tx, current.batch, userId, current.id);
    return { job, batch: current.batch };
  });

  if (retry.error === "missing") return res.status(404).json({ error: "Job not found" });
  if (retry.error === "empty") return res.status(409).json({ error: "No eligible URLs to retry" });
  if (retry.existing) return res.json(describeSubmission(retry.existing));
  return submitScan(retry.job, retry.batch, res);
});
// <---- Scan Submission and Retry END ---->


// <---- Scan Job History START ---->
// Modified by: Amiel Chavez
// Modified date: 20261122
// GET /api/jobs?page=1&pageSize=20&status=COMPLETED
router.get("/jobs", requireAccount, async (req, res) => {
  const { page = "1", pageSize = "20", status } = req.query;
  const positiveInteger = (value) =>
    typeof value === "string" && /^[1-9][0-9]*$/.test(value) && Number.isSafeInteger(Number(value));
  const offset = (Number(page) - 1) * Number(pageSize);
  if (!positiveInteger(page) || !positiveInteger(pageSize) || Number(pageSize) > 100 || offset > 2147483647) {
    return res.status(400).json({ error: "Use a positive page and a pageSize from 1 to 100" });
  }

  const statuses = ["QUEUED", "PROCESSING", "COMPLETED", "FAILED"];
  if (status !== undefined && !statuses.includes(status)) {
    return res.status(400).json({ error: "Invalid scan status" });
  }

  const userId = res.locals.account.id;
  const where = { ...accessibleJobWhere(userId), ...(status === undefined ? {} : { scanStatus: status }) };
  const [total, jobs] = await prisma.$transaction([
    prisma.scanJob.count({ where }),
    prisma.scanJob.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: offset,
      take: Number(pageSize),
      select: {
        id: true,
        urlBatchId: true,
        scanStatus: true,
        totalUrls: true,
        createdAt: true,
        startedAt: true,
        completedAt: true,
        batch: { select: { sourceFilename: true } },
        _count: { select: { results: { where: { checkedAt: { not: null } } } } },
      },
    }),
  ], { isolationLevel: "RepeatableRead" });

  return res.json({
    page: Number(page),
    pageSize: Number(pageSize),
    total,
    jobs: jobs.map((job) => ({
      jobId: job.id,
      batchId: job.urlBatchId,
      fileName: job.batch.sourceFilename,
      status: job.scanStatus,
      totalUrls: job.totalUrls,
      completedUrls: job._count.results,
      createdAt: job.createdAt,
      startedAt: job.startedAt,
      completedAt: job.completedAt,
    })),
  });
});
// <---- Scan Job History END ---->

// GET /api/jobs/:jobId
// Progress is computed by counting finished SCAN_RESULT rows rather than
// incrementing a shared counter, which avoids write contention between
// concurrent workers. The job's count columns are filled in once at completion.
router.get("/jobs/:jobId", requireAccount, requireAccessibleJob, async (_req, res) => {
  const job = res.locals.scanJob;
  const jobId = job.id;

  const completedCount = await prisma.scanResult.count({
    where: { scanJobId: jobId, checkedAt: { not: null } },
  });

  return res.json({
    jobId: job.id,
    status: job.scanStatus,
    totalUrls: job.totalUrls,
    completedUrls: completedCount,
  });
});

// <---- Scan Job Diagnostics START ---->
// Modified by: Amiel Chavez
// Modified date: 20261122
// GET /api/jobs/:jobId/diagnostics
function jobDiagnostics(scope) {
  return async (req, res) => {
    const jobId = Number(req.params.jobId);
    if (!/^[1-9][0-9]*$/.test(req.params.jobId) || jobId > 2147483647) {
      return res.status(400).json({ error: "Invalid job ID" });
    }

    const diagnostics = await prisma.$transaction(async (tx) => {
      const job = await tx.scanJob.findFirst({
        where: { id: jobId, ...scope(res.locals.account.id) },
      });
      if (!job) return null;

      const outcomes = await tx.scanResult.groupBy({
        by: ["technicalStatus", "failureType"],
        where: { scanJobId: job.id, checkedAt: { not: null } },
        _count: { _all: true },
      });

      let completedUrls = 0;
      let operationalUrls = 0;
      const failures = new Map();
      for (const outcome of outcomes) {
        const count = outcome._count._all;
        completedUrls += count;
        if (outcome.technicalStatus === "OPERATIONAL") {
          operationalUrls += count;
        } else {
          const type = outcome.failureType || outcome.technicalStatus || "UNKNOWN";
          failures.set(type, (failures.get(type) || 0) + count);
        }
      }

      return {
        jobId: job.id,
        status: job.scanStatus,
        createdAt: job.createdAt,
        startedAt: job.startedAt,
        completedAt: job.completedAt,
        totalUrls: job.totalUrls,
        completedUrls,
        operationalUrls,
        failuresByType: Object.fromEntries(failures),
      };
    }, { isolationLevel: "RepeatableRead" });

    if (!diagnostics) return res.status(404).json({ error: "Job not found" });
    return res.json(diagnostics);
  };
}

router.get("/jobs/:jobId/diagnostics", requireAccount, jobDiagnostics(accessibleJobWhere));
// <---- Scan Job Diagnostics END ---->

// <---- Platform Job Inspection START ---->
// Modified by: Amiel Chavez
// Modified date: 20261126
const requireAdministrator = requireInternalRole("ADMIN");

function parseJobSearchNumber(value) {
  return typeof value === "string" && /^[1-9][0-9]*$/.test(value) && Number(value) <= 2147483647
    ? Number(value)
    : null;
}

router.get("/admin/jobs", requireAccount, requireAdministrator, async (req, res) => {
  const { jobId, status, beforeId, limit = "20" } = req.query;
  const id = jobId === undefined ? undefined : parseJobSearchNumber(jobId);
  const before = beforeId === undefined ? undefined : parseJobSearchNumber(beforeId);
  const take = parseJobSearchNumber(limit);
  if (id === null || before === null || !take || take > 100) {
    return res.status(400).json({ error: "Use valid job and cursor IDs and a limit from 1 to 100" });
  }
  if (status !== undefined && !["QUEUED", "PROCESSING", "COMPLETED", "FAILED"].includes(status)) {
    return res.status(400).json({ error: "Invalid scan status" });
  }

  const jobs = await prisma.scanJob.findMany({
    where: {
      id: { equals: id, lt: before },
      scanStatus: status,
    },
    orderBy: { id: "desc" },
    take: take + 1,
    select: {
      id: true,
      scanStatus: true,
      totalUrls: true,
      createdAt: true,
      startedAt: true,
      completedAt: true,
      _count: { select: { results: { where: { checkedAt: { not: null } } } } },
    },
  });

  const page = jobs.slice(0, take);
  return res.json({
    jobs: page.map(({ id, scanStatus, _count, ...job }) => ({
      jobId: id, status: scanStatus, completedUrls: _count.results, ...job,
    })),
    nextBeforeId: jobs.length > take ? page.at(-1).id : null,
  });
});

router.get("/admin/jobs/:jobId/diagnostics", requireAccount, requireAdministrator, jobDiagnostics(() => ({})));
// <---- Platform Job Inspection END ---->


// GET /api/jobs/:jobId/results?status=A,B&q=text
// Returns every row of the uploaded file (valid, invalid and duplicate) with
// this job's scan result attached where one exists. Optional filters narrow
// `results`; `summary` always describes the whole job.
router.get("/jobs/:jobId/results", requireAccount, requireAccessibleJob, async (req, res) => {
  const jobId = res.locals.scanJob.id;

  const data = await getJobRows(jobId, parseFilters(req.query));
  if (!data) {
    return res.status(404).json({ error: "Job not found" });
  }
  const { job, rows, summary } = data;

  return res.json({
    jobId: job.id,
    batchId: job.urlBatchId,
    fileName: job.batch.sourceFilename,
    status: job.scanStatus,
    totalUrls: job.totalUrls, // URLs eligible for scanning
    startedAt: job.startedAt,
    completedAt: job.completedAt,
    summary,
    results: rows,
  });
});

// GET /api/jobs/:jobId/export?format=csv|xlsx&status=A,B&q=text
// Downloads the rows that match the filters (all rows when none are given).
router.get("/jobs/:jobId/export", requireAccount, requireAccessibleJob, async (req, res) => {
  const jobId = res.locals.scanJob.id;
  const format = String(req.query.format || "csv").toLowerCase();
  if (format !== "csv" && format !== "xlsx") {
    return res.status(400).json({ error: "format must be csv or xlsx" });
  }

  try {
    const filters = parseFilters(req.query);
    const data = await getJobRows(jobId, filters, { full: true });
    if (!data) {
      return res.status(404).json({ error: "Job not found" });
    }
    if (data.summary.totalRows === 0) {
      return res.status(400).json({ error: "No results available to export" });
    }
    if (data.rows.length === 0) {
      return res.status(400).json({ error: "No matching results to export" });
    }

    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `tracelink-job-${jobId}-${stamp}.${format}`;
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

    if (format === "csv") {
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      return res.send(buildCsv(data.rows));
    }

    const wb = await buildXlsx({ ...data, filters });
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    await wb.xlsx.write(res);
    return res.end();
  } catch (err) {
    console.error("Export failed:", err);
    logEvent("system_events", {
      event_type: "SERVICE_ERROR",
      severity: "ERROR",
      source_service: "api",
      action: "EXPORT_SCAN_REPORT",
      status: "FAILURE",
      correlation_id: res.locals.correlationId,
      actor_user_id: res.locals.account?.id,
      scan_job_id: Number.isInteger(jobId) ? jobId : undefined,
      message: `Export failed: ${err?.message ?? "unknown error"}`,
    });
    if (!res.headersSent) {
      return res.status(500).json({ error: "Export generation failed" });
    }
    return res.end();
  }
});

// <---- Manual Result Review START ---->
// Modified by: Amiel Chavez
// Modified date: 20261122
const overrideStatuses = [
  "OPERATIONAL", "RESTRICTED", "BROKEN", "CLIENT_ERROR", "SERVER_ERROR", "RATE_LIMITED",
  "TOO_MANY_REDIRECTS", "TIMEOUT", "NETWORK_ERROR", "UNKNOWN",
];

async function findReviewableResult(req, res, next) {
  const resultId = Number(req.params.resultId);
  if (!/^[1-9][0-9]*$/.test(req.params.resultId) || resultId > 2147483647) {
    return res.status(400).json({ error: "Invalid scan result ID" });
  }

  const reviewerId = res.locals.account.id;
  const result = await prisma.scanResult.findFirst({
    where: {
      id: resultId,
      job: accessibleJobWhere(reviewerId),
    },
  });
  if (!result) return res.status(404).json({ error: "Scan result not found" });
  if (!result.checkedAt) return res.status(409).json({ error: "Scan result is still processing" });
  res.locals.reviewResult = result;
  res.locals.reviewerId = reviewerId;
  return next();
}

router.get("/results/:resultId/reviews", requireAccount, findReviewableResult, async (_req, res) => {
  const result = res.locals.reviewResult;
  const reviews = await prisma.manualReview.findMany({
    where: { scanResultId: result.id },
    orderBy: { id: "desc" },
  });
  return res.json({
    scanResultId: result.id,
    automatedStatus: result.technicalStatus,
    effectiveStatus: reviews[0]?.overrideStatus ?? result.technicalStatus,
    reviews,
  });
});

router.post("/results/:resultId/reviews", requireAccount, findReviewableResult, async (req, res) => {
  const { decision, reason, overrideStatus } = req.body ?? {};
  if (!["CONFIRMED", "OVERRIDDEN"].includes(decision) ||
      typeof reason !== "string" || !reason.trim() || reason.trim().length > 1000 ||
      (decision === "OVERRIDDEN" && !overrideStatuses.includes(overrideStatus)) ||
      (decision === "CONFIRMED" && overrideStatus != null)) {
    return res.status(400).json({ error: "Provide a valid decision, reason, and status for overrides" });
  }

  const review = await prisma.manualReview.create({
    data: {
      scanResultId: res.locals.reviewResult.id,
      reviewerId: res.locals.reviewerId,
      decision,
      reason: reason.trim(),
      overrideStatus: decision === "OVERRIDDEN" ? overrideStatus : null,
    },
  });
  return res.status(201).json(review);
});
// <---- Manual Result Review END ---->

// <---- Scan Result Details START ---->
// Modified by: Amiel Chavez
// Modified date: 20261122
router.get("/results/:resultId", requireAccount, async (req, res) => {
  const resultId = Number(req.params.resultId);
  if (!/^[1-9][0-9]*$/.test(req.params.resultId) || resultId > 2147483647) {
    return res.status(400).json({ error: "Invalid scan result ID" });
  }

  const result = await prisma.scanResult.findFirst({
    where: { id: resultId, job: accessibleJobWhere(res.locals.account.id) },
    include: {
      url: { select: { originalUrl: true, normalizedUrl: true, sourceRowNumber: true } },
      pageAnalysis: { include: { aiEvaluation: true } },
      manualReviews: { orderBy: { id: "desc" } },
    },
  });
  if (!result) return res.status(404).json({ error: "Scan result not found" });

  const { pageAnalysis, manualReviews, ...technicalResult } = result;
  const { aiEvaluation = null, ...analysis } = pageAnalysis ?? {};
  return res.json({
    technicalResult,
    pageAnalysis: pageAnalysis ? analysis : null,
    aiEvaluation,
    effectiveStatus: manualReviews[0]?.overrideStatus ?? result.technicalStatus,
    manualReviews,
  });
});
// <---- Scan Result Details END ---->


module.exports = router;
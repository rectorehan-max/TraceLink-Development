const express = require("express");
const prisma = require("../lib/prisma");
const { scanQueue, hasScanWorker } = require("../queue/queue");
const { currentActor, lifecycleTransaction } = require("../lib/accountLifecycle");
const { needsRevalidation } = require("../lib/scanRetryPolicy");
const { failQueueSubmission, recordScanOutcome } = require("../lib/scanOutcomes");
const { findReusable, fingerprintOf } = require("../lib/scanCache");
const { requireAccount, requireInternalRole } = require("../lib/accountSession");
const { getJobRows, parseFilters, aiTokens } = require("../lib/jobRows");
const { getCohortAnalytics, parseCohort } = require("../lib/cohortAnalytics");
const { completeAssignment } = require("../lib/reviewAssignment");
const { effectiveStatus, reviewOrder } = require("../lib/resultReview");
const { buildCsv, buildXlsx } = require("../lib/buildExport");
const { logEvent, logSecurity } = require("../lib/logger");

const {
  requireSeoUser, batchScope, accessibleJobWhere, writableWorkspace, workspaceAction, workspaceActionSelect, workspaceRoleDenied, scanWrite, deny, notFound,
} = require("../lib/scanAuthorization");

const router = express.Router();
const requireAdministrator = requireInternalRole("ADMIN");
const activeStatuses = ["QUEUED", "PROCESSING"];
const maxRevalidationDepth = 3;

// <---- Personal and Workspace Scan Access START ---->
// Modified by: Amiel Chavez
// Modified date: 20261122
async function requireAccessibleJob(req, res, next) {
  return loadAccessibleJob(req, res, next, false);
}

async function requireExportableJob(req, res, next) {
  return loadAccessibleJob(req, res, next, true);
}

async function loadAccessibleJob(req, res, next, exporting) {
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
    ...(exporting && { include: { batch: { select: { workspace: workspaceActionSelect(userId) } } } }),
  });
  if (!job) return res.status(404).json({ error: "Job not found" });
  if (exporting) {
    const { workspace } = job.batch;
    const failure = workspaceRoleDenied(workspace, workspace?.members[0]?.role, "export");
    if (failure) return deny(res, failure);
  }
  res.locals.scanJob = job;
  return next();
}
// <---- Personal and Workspace Scan Access END ---->

// <---- Scan Submission and Retry START ---->
// Modified by: Amiel Chavez
// Modified date: 20261122
async function createProcessingJob(tx, batch, userId, source) {
  await tx.urlBatch.update({
    where: { id: batch.id },
    data: { batchStatus: "PROCESSING" },
  });
  return tx.scanJob.create({
    data: {
      urlBatchId: batch.id,
      initiatedByUserId: userId,
      ...(source && {
        retryOfJobId: source.id,
        revalidationDepth: source.revalidationDepth + 1,
        selectedUrlIds: batch.urls.map(({ id }) => id),
      }),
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
    ...(job.revalidationDepth ? { selectedUrlCount: job.totalUrls } : {}),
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
  // Selective jobs already filtered suitable hits inside the write transaction.
  const { pending, reusedCount } = job.retryOfJobId
    ? { pending: batch.urls, reusedCount: 0 }
    : await reuseFreshResults(job, batch, correlationId);
  let unavailableWorker = false;
  try {
    if (pending.length) {
      if (job.revalidationDepth && !(await hasScanWorker())) {
        unavailableWorker = true;
        throw new Error("No active scan worker");
      }
      await scanQueue.addBulk(
        pending.map((url) => ({
          name: "validate-url",
          opts: { jobId: `scan-${job.id}-url-${url.id}`, attempts: 3, backoff: { type: "transient-url" } },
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
      failure_type: unavailableWorker ? "WORKER_UNAVAILABLE" : "QUEUE_SUBMISSION_FAILED",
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
    return res.status(503).json({
      error: unavailableWorker ? "No active scan worker. Try again from the failed job when a worker is available."
        : "Could not submit the scan to the queue",
      jobId: job.id,
    });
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
router.post("/batches/:batchId/scan", requireAccount, requireSeoUser, async (req, res) => {
  const batchId = Number(req.params.batchId);
  if (!Number.isInteger(batchId) || batchId < 1 || batchId > 2147483647) {
    return res.status(400).json({ error: "Invalid batch ID" });
  }

  const outcome = await scanWrite(req, res, async (tx, userId) => {
    const batch = await tx.urlBatch.findFirst({
      where: {
        id: batchId,
        ...batchScope(userId),
      },
      include: { urls: { where: { isProcessable: true } }, workspace: workspaceActionSelect(userId) },
    });
    if (!batch) return notFound("Batch");
    const failure = workspaceAction(batch.workspace, batch.workspace?.members[0]?.role, "submit");
    if (failure) return failure;
    if (!batch.urls.length) return { status: 400, error: "No eligible URLs to scan in this batch" };
    await lockBatch(tx, batch.id);
    if (await overlappingJob(tx, batch, batch.urls, true)) {
      return { status: 409, error: "A selective scan already covers URLs in this batch" };
    }
    return { job: await createProcessingJob(tx, batch, userId), batch };
  });
  if (outcome.error) return deny(res, outcome);
  return submitScan(outcome.job, outcome.batch, res);
});

function lockBatch(tx, id) {
  return tx.$queryRaw`SELECT url_batch_id FROM url_batch WHERE url_batch_id = ${id} FOR UPDATE`;
}

// All submissions hold the lifecycle lock. Other scopes can scan the same
// URL independently. Existing regular-vs-regular submission behavior remains.
async function overlappingJob(tx, batch, urls, selectiveOnly) {
  if (!urls.length) return false;
  const scope = batch.workspaceId === null ? { workspaceId: null, uploadedByUserId: batch.uploadedByUserId }
    : { workspaceId: batch.workspaceId };
  const active = await tx.scanJob.findMany({
    where: {
      scanStatus: { in: activeStatuses }, batch: scope,
      ...(selectiveOnly && { revalidationDepth: { gt: 0 } }),
    },
    select: { urlBatchId: true, selectedUrlIds: true },
  });
  if (!active.length) return false;
  return Boolean(await tx.url.findFirst({
    where: {
      isProcessable: true,
      normalizedUrl: { in: urls.map(({ normalizedUrl }) => normalizedUrl) },
      OR: active.map((job) => ({
        urlBatchId: job.urlBatchId,
        ...(job.selectedUrlIds.length && { id: { in: job.selectedUrlIds } }),
      })),
    },
    select: { id: true },
  }));
}

function selectiveScan({ internal = false, failedOnly = false } = {}) {
  return async (req, res) => {
    const id = parseJobSearchNumber(req.params.jobId);
    if (!id) return deny(res, { status: 400, error: "Invalid job ID" });
    const preview = req.method === "GET";
    const rawUrlId = preview ? req.query.urlId : req.body?.urlId;
    const urlId = ["number", "string"].includes(typeof rawUrlId)
      ? parseJobSearchNumber(String(rawUrlId))
      : null;
    if (rawUrlId !== undefined && (!urlId || failedOnly)) {
      return deny(res, { status: 400, error: "Use a valid URL ID with revalidate" });
    }
    const plan = async (tx, userId) => {
      const where = { id, ...(internal ? {} : accessibleJobWhere(userId)) };
      const source = await tx.scanJob.findFirst({ where, select: { urlBatchId: true } });
      if (!source) return notFound("Job");
      await lockBatch(tx, source.urlBatchId);
      const current = await tx.scanJob.findFirst({
        where,
        include: {
          retryJob: true,
          results: { where: { checkedAt: { not: null } }, select: {
            urlId: true, technicalStatus: true, failureType: true, httpStatusCode: true,
          } },
          batch: { include: {
            urls: { where: { isProcessable: true }, orderBy: { id: "asc" } },
            workspace: workspaceActionSelect(userId),
            uploadedBy: { select: { accountStatus: true } },
          } },
        },
      });
      if (!current) return notFound("Job");
      const { batch } = current;
      const failure = writableWorkspace(batch.workspace);
      if (!preview && failure) return failure;
      const permissionFailure = internal ? undefined :
        workspaceRoleDenied(batch.workspace, batch.workspace?.members[0]?.role, "refresh");
      if (!preview && permissionFailure) return permissionFailure;
      if (!preview && internal && !batch.workspace && batch.uploadedBy.accountStatus !== "ACTIVE") {
        return { status: 409, error: "The personal batch owner is inactive" };
      }
      const sourceFailed = current.scanStatus === "FAILED";
      if (!preview && (failedOnly ? !sourceFailed : activeStatuses.includes(current.scanStatus))) {
        return { status: 409, error: failedOnly ? "Only failed scans can be retried" : "Wait for the source scan to finish" };
      }
      if (!preview && current.retryJob) {
        if (urlId && !current.retryJob.selectedUrlIds.includes(urlId)) {
          return { status: 409, error: "This source job already has a selective follow-up for other URLs" };
        }
        return { existing: current.retryJob };
      }
      if (!preview && current.revalidationDepth >= maxRevalidationDepth) {
        return { status: 409, error: "The selective scan retry limit was reached" };
      }
      const batchActive = await tx.scanJob.findFirst({
        where: { urlBatchId: batch.id, scanStatus: { in: activeStatuses } },
        select: { id: true },
      });
      if (!preview && batchActive) return { status: 409, error: "A scan is already active for this batch" };

      const priorSelection = new Set(current.selectedUrlIds);
      const previous = new Map(current.results.map((result) => [result.urlId, result]));
      const urls = batch.urls.filter((url) =>
        (!urlId || url.id === urlId) && (!priorSelection.size || priorSelection.has(url.id)));
      if (urlId && !urls.length) return notFound("Processable URL in the source job");
      const candidates = urls.filter((url) => needsRevalidation(previous.get(url.id), sourceFailed));
      const { pending, reusable } = await findReusable({ ...batch, urls: candidates }, tx);
      const scopeOverlap = !batchActive && await overlappingJob(tx, batch, pending, false);
      if (preview) return { preview: {
        jobId: id,
        eligibleUrlIds: pending.map((url) => url.id),
        freshUrlIds: reusable.map(({ url }) => url.id),
        excludedUrlCount: urls.length - candidates.length,
        batchActive: Boolean(batchActive),
        scopeOverlap,
        workspaceArchived: Boolean(failure),
        permissionDisabled: Boolean(permissionFailure),
        permissionCode: permissionFailure?.code ?? null,
        personalOwnerInactive: !batch.workspace && batch.uploadedBy.accountStatus !== "ACTIVE",
        retryJobId: current.retryJob?.id ?? null,
        retryLimitReached: current.revalidationDepth >= maxRevalidationDepth,
      } };
      if (scopeOverlap) return { status: 409, error: "An active scan already covers eligible URLs in this scope" };
      if (!pending.length) return { status: 409, error: "No eligible stale, failed or unsuitable URLs" };

      const selectedBatch = { ...batch, urls: pending };
      const job = await createProcessingJob(tx, selectedBatch, userId, current);
      return { job, batch: selectedBatch };
    };
    const result = internal
      ? await lifecycleTransaction(async (tx) => {
        const actor = await currentActor(tx, req, res);
        if (!actor) return { status: 401, error: "Sign-in required" };
        if (actor.internalRole !== "ADMIN") return { status: 403, error: "Administrator access required" };
        return plan(tx, actor.id);
      })
      : await scanWrite(req, res, plan);

    if (result.error) return deny(res, result);
    if (result.preview) return res.json(result.preview);
    if (result.existing) return res.json(describeSubmission(result.existing));
    logSecurity(req, res, {
      event_type: "SCAN_REVALIDATION_REQUESTED", action: failedOnly ? "RETRY_SCAN" : "REFRESH_SCAN",
      severity: "INFO", status: "SUCCESS",
      metadata: { source_job_id: id, scan_job_id: result.job.id, selected_urls: result.job.totalUrls },
    });
    return submitScan(result.job, result.batch, res);
  };
}

router.post("/jobs/:jobId/retry", requireAccount, requireSeoUser, selectiveScan({ failedOnly: true }));
router.post("/jobs/:jobId/revalidate", requireAccount, requireSeoUser, selectiveScan());
router.post("/admin/jobs/:jobId/retry", requireAccount, requireAdministrator, selectiveScan({ internal: true, failedOnly: true }));
router.get("/admin/jobs/:jobId/revalidation", requireAccount, requireAdministrator, selectiveScan({ internal: true }));
router.get("/jobs/:jobId/revalidation", requireAccount, requireSeoUser, selectiveScan());
router.post("/admin/jobs/:jobId/revalidate", requireAccount, requireAdministrator, selectiveScan({ internal: true }));
// <---- Scan Submission and Retry END ---->


// <---- Scan Job History START ---->
// Modified by: Amiel Chavez
// Modified date: 20261122
// GET /api/jobs?page=1&pageSize=20&status=COMPLETED
router.get("/jobs", requireAccount, requireSeoUser, async (req, res) => {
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

router.get("/jobs/analytics", requireAccount, requireSeoUser, async (req, res) => {
  const ids = parseCohort(req.query.jobIds);
  if (!ids) return res.status(400).json({ error: "Provide 1 to 15 distinct positive job IDs" });
  return res.set("Cache-Control", "private, no-store")
    .json(await getCohortAnalytics(res.locals.account.id, ids));
});

// GET /api/jobs/:jobId
// Progress is computed by counting finished SCAN_RESULT rows rather than
// incrementing a shared counter, which avoids write contention between
// concurrent workers. The job's count columns are filled in once at completion.
router.get("/jobs/:jobId", requireAccount, requireSeoUser, requireAccessibleJob, async (_req, res) => {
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

router.get("/jobs/:jobId/analytics", requireAccount, requireSeoUser, requireAccessibleJob, async (_req, res) => {
  const snapshot = await getJobRows(res.locals.scanJob.id);
  if (!snapshot) return deny(res, notFound("Job"));
  const { job, rows } = snapshot;
  const checked = rows.filter((row) => row.checkedAt && row.inputStatus === "VALID" &&
    !["NOT_SELECTED", "PENDING"].includes(row.originalStatus));
  const tally = (values) => {
    const counts = new Map();
    for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
    return Object.fromEntries(counts);
  };
  return res.json({
    jobId: job.id,
    status: job.scanStatus,
    coverage: {
      uploadedRows: rows.length,
      eligibleRows: job.batch.validCount,
      selectedRows: job.totalUrls,
      checkedRows: checked.length,
      analyzedRows: checked.filter((row) => row.analysisStatus !== null).length,
      evaluationCompletedRows: checked.filter((row) => row.ai?.evaluationStatus === "COMPLETED").length,
    },
    originalStatuses: tally(checked.map((row) => row.originalStatus)),
    effectiveStatuses: tally(checked.map((row) => row.effectiveStatus)),
    findings: tally(checked.flatMap((row) => row.findings)),
    evaluations: tally(checked.flatMap((row) => aiTokens(row.ai))),
    originalFailureTypes: tally(checked.map((row) => row.failureType).filter(Boolean)),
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

router.get("/jobs/:jobId/diagnostics", requireAccount, requireSeoUser, jobDiagnostics(accessibleJobWhere));
// <---- Scan Job Diagnostics END ---->

// <---- Platform Job Inspection START ---->
// Modified by: Amiel Chavez
// Modified date: 20261126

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
router.get("/jobs/:jobId/results", requireAccount, requireSeoUser, requireAccessibleJob, async (req, res) => {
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
    ...(job.retryOfJobId && { retryOfJobId: job.retryOfJobId }),
    startedAt: job.startedAt,
    completedAt: job.completedAt,
    summary,
    results: rows,
  });
});

// GET /api/jobs/:jobId/export?format=csv|xlsx&status=A,B&q=text
// Downloads the rows that match the filters (all rows when none are given).
router.get("/jobs/:jobId/export", requireAccount, requireSeoUser, requireExportableJob, async (req, res) => {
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
      res.send(buildCsv(data.rows));
    } else {
      const wb = await buildXlsx({ ...data, filters });
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      await wb.xlsx.write(res);
      res.end();
    }

    logEvent("system_events", {
      event_type: "SCAN_REPORT_EXPORTED",
      severity: "INFO",
      source_service: "api",
      action: "EXPORT_SCAN_REPORT",
      status: "SUCCESS",
      correlation_id: res.locals.correlationId,
      actor_user_id: res.locals.account.id,
      scan_job_id: jobId,
      message: `Generated ${format.toUpperCase()} export with ${data.rows.length} rows`,
    });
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
  return next();
}

router.get("/results/:resultId/reviews", requireAccount, requireSeoUser, findReviewableResult, async (_req, res) => {
  const result = res.locals.reviewResult;
  const reviews = await prisma.manualReview.findMany({
    where: { scanResultId: result.id },
    orderBy: reviewOrder,
  });
  return res.json({
    scanResultId: result.id,
    automatedStatus: result.technicalStatus,
    effectiveStatus: effectiveStatus(result.technicalStatus, reviews[0]),
    reviews,
  });
});

router.post("/results/:resultId/reviews", requireAccount, requireSeoUser, async (req, res) => {
  const resultId = Number(req.params.resultId);
  if (!/^[1-9][0-9]*$/.test(req.params.resultId) || resultId > 2147483647) {
    return res.status(400).json({ error: "Invalid scan result ID" });
  }
  const { decision, reason, overrideStatus } = req.body ?? {};
  if (!["CONFIRMED", "OVERRIDDEN"].includes(decision) ||
      typeof reason !== "string" || !reason.trim() || reason.trim().length > 1000 ||
      (decision === "OVERRIDDEN" && !overrideStatuses.includes(overrideStatus)) ||
      (decision === "CONFIRMED" && overrideStatus != null)) {
    return res.status(400).json({ error: "Provide a valid decision, reason, and status for overrides" });
  }

  const review = await scanWrite(req, res, async (tx, reviewerId) => {
    const result = await tx.scanResult.findFirst({
      where: { id: resultId, job: accessibleJobWhere(reviewerId) },
      select: { checkedAt: true, job: { select: { batch: { select: { workspace: workspaceActionSelect(reviewerId) } } } } },
    });
    if (!result) return notFound("Scan result");
    const { workspace } = result.job.batch;
    const failure = workspaceAction(workspace, workspace?.members[0]?.role, "review");
    if (failure) return failure;
    if (!result.checkedAt) return { status: 409, error: "Scan result is still processing" };
    const created = await tx.manualReview.create({
      data: {
        scanResultId: resultId,
        reviewerId,
        createdAt: new Date(),
        decision,
        reason: reason.trim(),
        overrideStatus: decision === "OVERRIDDEN" ? overrideStatus : null,
      },
    });
    if (result.job.batch.workspace) await completeAssignment(tx, created);
    return created;
  });
  if (review.error) return deny(res, review);
  return res.status(201).json(review);
});
// <---- Manual Result Review END ---->

// <---- Scan Result Details START ---->
// Modified by: Amiel Chavez
// Modified date: 20261122
router.get("/results/:resultId", requireAccount, requireSeoUser, async (req, res) => {
  const resultId = Number(req.params.resultId);
  if (!/^[1-9][0-9]*$/.test(req.params.resultId) || resultId > 2147483647) {
    return res.status(400).json({ error: "Invalid scan result ID" });
  }

  const result = await prisma.scanResult.findFirst({
    where: { id: resultId, job: accessibleJobWhere(res.locals.account.id) },
    include: {
      url: { select: { originalUrl: true, normalizedUrl: true, sourceRowNumber: true } },
      pageAnalysis: { include: { aiEvaluation: true } },
      manualReviews: { orderBy: reviewOrder },
    },
  });
  if (!result) return res.status(404).json({ error: "Scan result not found" });

  const { pageAnalysis, manualReviews, ...technicalResult } = result;
  const { aiEvaluation = null, ...analysis } = pageAnalysis ?? {};
  return res.json({
    technicalResult,
    pageAnalysis: pageAnalysis ? analysis : null,
    aiEvaluation,
    automatedStatus: result.technicalStatus,
    effectiveStatus: effectiveStatus(result.technicalStatus, result.checkedAt ? manualReviews[0] : null),
    manualReviews,
  });
});
// <---- Scan Result Details END ---->


module.exports = router;

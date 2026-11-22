const express = require("express");
const prisma = require("../lib/prisma");
const { scanQueue } = require("../queue/queue");
const { getCurrentUserId } = require("../lib/currentUser");
const { getJobRows, parseFilters } = require("../lib/jobRows");
const { buildCsv, buildXlsx } = require("../lib/buildExport");

const router = express.Router();

// POST /api/batches/:batchId/scan
router.post("/batches/:batchId/scan", async (req, res) => {
  const batchId = Number(req.params.batchId);
  if (!Number.isInteger(batchId)) {
    return res.status(400).json({ error: "Invalid batch ID" });
  }

  const batch = await prisma.urlBatch.findUnique({
    where: { id: batchId },
    include: { urls: { where: { isProcessable: true } } },
  });

  if (!batch) {
    return res.status(404).json({ error: "Batch not found" });
  }
  if (batch.urls.length === 0) {
    return res.status(400).json({ error: "No eligible URLs to scan in this batch" });
  }

  const userId = await getCurrentUserId();

  const job = await prisma.scanJob.create({
    data: {
      urlBatchId: batch.id,
      initiatedByUserId: userId,
      totalUrls: batch.urls.length,
      scanStatus: "PROCESSING",
      startedAt: new Date(),
    },
  });

  // One task per eligible URL. addBulk keeps this fast for large batches.
  await scanQueue.addBulk(
    batch.urls.map((url) => ({
      name: "validate-url",
      data: { jobId: job.id, urlId: url.id, url: url.normalizedUrl },
    }))
  );

  await prisma.urlBatch.update({
    where: { id: batch.id },
    data: { batchStatus: "PROCESSING" },
  });

  // Respond immediately: the whole point of the queue.
  return res.status(202).json({
    jobId: job.id,
    batchId: batch.id,
    totalUrls: job.totalUrls,
    status: job.scanStatus,
  });
});

// GET /api/jobs/:jobId
// Progress is computed by counting finished SCAN_RESULT rows rather than
// incrementing a shared counter, which avoids write contention between
// concurrent workers. The job's count columns are filled in once at completion.
router.get("/jobs/:jobId", async (req, res) => {
  const jobId = Number(req.params.jobId);
  if (!Number.isInteger(jobId)) {
    return res.status(400).json({ error: "Invalid job ID" });
  }

  const job = await prisma.scanJob.findUnique({ where: { id: jobId } });
  if (!job) {
    return res.status(404).json({ error: "Job not found" });
  }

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

// GET /api/jobs/:jobId/results?status=A,B&q=text
// Returns every row of the uploaded file (valid, invalid and duplicate) with
// this job's scan result attached where one exists. Optional filters narrow
// `results`; `summary` always describes the whole job.
router.get("/jobs/:jobId/results", async (req, res) => {
  const jobId = Number(req.params.jobId);
  if (!Number.isInteger(jobId)) {
    return res.status(400).json({ error: "Invalid job ID" });
  }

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
router.get("/jobs/:jobId/export", async (req, res) => {
  const jobId = Number(req.params.jobId);
  if (!Number.isInteger(jobId)) {
    return res.status(400).json({ error: "Invalid job ID" });
  }
  const format = String(req.query.format || "csv").toLowerCase();
  if (format !== "csv" && format !== "xlsx") {
    return res.status(400).json({ error: "format must be csv or xlsx" });
  }

  try {
    const filters = parseFilters(req.query);
    const data = await getJobRows(jobId, filters);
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
  "OPERATIONAL", "RESTRICTED", "BROKEN", "CLIENT_ERROR", "SERVER_ERROR",
  "TOO_MANY_REDIRECTS", "TIMEOUT", "NETWORK_ERROR", "UNKNOWN",
];

async function findReviewableResult(req, res, next) {
  const resultId = Number(req.params.resultId);
  if (!/^[1-9][0-9]*$/.test(req.params.resultId) || resultId > 2147483647) {
    return res.status(400).json({ error: "Invalid scan result ID" });
  }

  const reviewerId = await getCurrentUserId();
  const result = await prisma.scanResult.findFirst({
    where: {
      id: resultId,
      job: { initiatedByUserId: reviewerId, batch: { uploadedByUserId: reviewerId } },
    },
  });
  if (!result) return res.status(404).json({ error: "Scan result not found" });
  if (!result.checkedAt) return res.status(409).json({ error: "Scan result is still processing" });
  res.locals.reviewResult = result;
  res.locals.reviewerId = reviewerId;
  return next();
}

router.get("/results/:resultId/reviews", findReviewableResult, async (_req, res) => {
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

router.post("/results/:resultId/reviews", findReviewableResult, async (req, res) => {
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


module.exports = router;
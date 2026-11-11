const express = require("express");
const prisma = require("../lib/prisma");
const { scanQueue } = require("../queue/queue");
const { getCurrentUserId } = require("../lib/currentUser");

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

// GET /api/jobs/:jobId/results
router.get("/jobs/:jobId/results", async (req, res) => {
  const jobId = Number(req.params.jobId);
  if (!Number.isInteger(jobId)) {
    return res.status(400).json({ error: "Invalid job ID" });
  }

  const job = await prisma.scanJob.findUnique({
    where: { id: jobId },
    include: {
      batch: true,
      results: {
        include: { url: true },
        orderBy: { id: "asc" },
      },
    },
  });

  if (!job) {
    return res.status(404).json({ error: "Job not found" });
  }

  // The response shape is unchanged from the earlier prototype so the
  // frontend keeps working.
  return res.json({
    jobId: job.id,
    batchId: job.urlBatchId,
    fileName: job.batch.sourceFilename,
    status: job.scanStatus,
    totalUrls: job.totalUrls,
    startedAt: job.startedAt,
    completedAt: job.completedAt,

    results: job.results.map((result) => ({
      resultId: result.id,
      url: {
        id: result.url.id,
        original: result.url.originalUrl,
        normalized: result.url.normalizedUrl,
        isDuplicate: result.url.inputStatus === "DUPLICATE",
      },
      httpStatus: result.httpStatusCode,
      statusLabel: result.technicalStatus,
      finalUrl: result.finalUrl,
      redirectCount: result.redirectCount,
      errorType: result.failureType,
      responseTimeMs: result.responseTimeMs,
      contentType: result.contentType,
      checkedAt: result.checkedAt,
    })),
  });
});

module.exports = router;

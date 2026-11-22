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

// <---- Scan Job Diagnostics START ---->
// Modified by: Amiel Chavez
// Modified date: 20261122
// GET /api/jobs/:jobId/diagnostics
router.get("/jobs/:jobId/diagnostics", async (req, res) => {
  const jobId = Number(req.params.jobId);
  if (!/^[1-9][0-9]*$/.test(req.params.jobId) || jobId > 2147483647) {
    return res.status(400).json({ error: "Invalid job ID" });
  }

  const userId = await getCurrentUserId();
  const diagnostics = await prisma.$transaction(async (tx) => {
    const job = await tx.scanJob.findFirst({
      where: { id: jobId, initiatedByUserId: userId },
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
});
// <---- Scan Job Diagnostics END ---->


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

module.exports = router;
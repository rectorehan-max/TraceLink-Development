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

// <---- Scan Job History START ---->
// Modified by: Amiel Chavez
// Modified date: 20261122
// GET /api/jobs?page=1&pageSize=20&status=COMPLETED
router.get("/jobs", async (req, res) => {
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

  const userId = await getCurrentUserId();
  const where = { initiatedByUserId: userId, ...(status === undefined ? {} : { scanStatus: status }) };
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

module.exports = router;
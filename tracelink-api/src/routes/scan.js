const express = require("express");
const prisma = require("../lib/prisma");
const { scanQueue } = require("../queue/queue");
const { requireAccount } = require("../lib/accountSession");
const { getJobRows, parseFilters } = require("../lib/jobRows");
const { buildCsv, buildXlsx } = require("../lib/buildExport");

const router = express.Router();

// <---- Personal and Workspace Scan Access START ---->
// Modified by: Amiel Chavez
// Modified date: 20261122
function workspaceBatchAccess(userId) {
  return { workspace: { members: { some: { userId } } } };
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
      OR: [
        { initiatedByUserId: userId, batch: { workspaceId: null, uploadedByUserId: userId } },
        { batch: workspaceBatchAccess(userId) },
      ],
    },
  });
  if (!job) return res.status(404).json({ error: "Job not found" });
  res.locals.scanJob = job;
  return next();
}
// <---- Personal and Workspace Scan Access END ---->

// POST /api/batches/:batchId/scan
router.post("/batches/:batchId/scan", requireAccount, async (req, res) => {
  const batchId = Number(req.params.batchId);
  if (!Number.isInteger(batchId) || batchId < 1 || batchId > 2147483647) {
    return res.status(400).json({ error: "Invalid batch ID" });
  }

  const batch = await prisma.urlBatch.findFirst({
    where: {
      id: batchId,
      OR: [
        { workspaceId: null, uploadedByUserId: res.locals.account.id },
        workspaceBatchAccess(res.locals.account.id),
      ],
    },
    include: { urls: { where: { isProcessable: true } } },
  });

  if (!batch) {
    return res.status(404).json({ error: "Batch not found" });
  }
  if (batch.urls.length === 0) {
    return res.status(400).json({ error: "No eligible URLs to scan in this batch" });
  }

  const userId = res.locals.account.id;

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
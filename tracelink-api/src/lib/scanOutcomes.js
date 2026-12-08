// Author: Amiel Chavez
// Created date: 20261122
// Modified by: Rehan Recto
// Date: 20261202
const prisma = require("./prisma");
const { logEvent } = require("./logger");
const { refreshCacheRecord } = require("./scanCache");

// <---- Scan Outcome Tracking START ---->
const workerFailure = "WORKER_TASK_FAILED";

async function withProcessingJob(jobId, apply) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.scanJob.findUnique({
      where: { id: jobId },
      select: { urlBatchId: true },
    });
    if (!existing) return null;

    // Job creation also updates this row first. Serialize updates for scans of the same batch.
    await tx.$queryRaw`SELECT url_batch_id FROM url_batch WHERE url_batch_id = ${existing.urlBatchId} FOR UPDATE`;
    const job = await tx.scanJob.findUnique({ where: { id: jobId } });
    if (job?.scanStatus !== "PROCESSING") return null;
    return apply(tx, job);
  });
}

async function finishJob(tx, job, status, counts = {}) {
  await tx.scanJob.update({
    where: { id: job.id },
    data: { scanStatus: status, completedAt: new Date(), ...counts },
  });
  await tx.urlBatch.updateMany({
    where: { id: job.urlBatchId, scanJobs: { none: { id: { gt: job.id } } } },
    data: { batchStatus: status },
  });
}

async function recordScanOutcome(jobId, urlId, data) {
  const finished = await withProcessingJob(jobId, async (tx, job) => {
    if (job.selectedUrlIds.length && !job.selectedUrlIds.includes(urlId)) return null;
    const existing = await tx.scanResult.findFirst({
      where: { scanJobId: jobId, urlId, checkedAt: { not: null } },
      select: { id: true },
    });

    if (!existing) {
      const saved = await tx.scanResult.create({
        data: { ...data, scanJobId: jobId, urlId, checkedAt: new Date() },
      });
      // Keeps the link's cache record in step with its latest real check.
      await refreshCacheRecord(tx, job.urlBatchId, urlId, saved);
    }

    const groups = await tx.scanResult.groupBy({
      by: ["technicalStatus"],
      where: { scanJobId: jobId, checkedAt: { not: null } },
      _count: { _all: true },
    });
    const processedCount = groups.reduce((total, group) => total + group._count._all, 0);
    if (processedCount < job.totalUrls) return null;

    const successCount = groups.find((group) => group.technicalStatus === "OPERATIONAL")?._count._all ?? 0;
    const status = groups.some((group) => group.technicalStatus === workerFailure) ? "FAILED" : "COMPLETED";
    await finishJob(tx, job, status, { processedCount, successCount, failedCount: processedCount - successCount });
    return {
      status,
      totalUrls: job.totalUrls,
      processedCount,
      successCount,
      failedCount: processedCount - successCount,
      durationMs: job.startedAt ? Date.now() - new Date(job.startedAt).getTime() : null,
    };
  });

  // Written after the transaction has committed, so the log never reports a
  // job as finished when the database change was rolled back.
  if (finished) {
    logEvent("processing_events", {
      event_type: finished.status === "COMPLETED" ? "SCAN_JOB_COMPLETED" : "SCAN_JOB_FAILED",
      scan_job_id: jobId,
      status: finished.status,
      duration_ms: finished.durationMs,
      metadata: {
        total_urls: finished.totalUrls,
        processed: finished.processedCount,
        succeeded: finished.successCount,
        failed: finished.failedCount,
      },
    });
  }
  return finished;
}

async function recordTerminalTaskFailure(job) {
  if (!job) return;
  const { jobId, urlId } = job.data;
  await recordScanOutcome(jobId, urlId, {
    technicalStatus: workerFailure,
    failureType: workerFailure,
    failureDetail: "The worker task failed before saving a scan result.",
  });
}

const failQueueSubmission = (jobId) => withProcessingJob(jobId, (tx, job) => finishJob(tx, job, "FAILED"));
// <---- Scan Outcome Tracking END ---->

module.exports = { recordScanOutcome, recordTerminalTaskFailure, failQueueSubmission };
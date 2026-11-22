// Author: Amiel Chavez
// Created date: 20261122
const prisma = require("./prisma");

// <---- Scan Outcome Tracking START ---->
const workerFailure = "WORKER_TASK_FAILED";

async function withProcessingJob(jobId, apply) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.scanJob.findUnique({
      where: { id: jobId },
      select: { urlBatchId: true },
    });
    if (!existing) return;

    // Job creation also updates this row first. Serialize updates for scans of the same batch.
    await tx.$queryRaw`SELECT url_batch_id FROM url_batch WHERE url_batch_id = ${existing.urlBatchId} FOR UPDATE`;
    const job = await tx.scanJob.findUnique({ where: { id: jobId } });
    if (job?.scanStatus !== "PROCESSING") return;
    await apply(tx, job);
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
  await withProcessingJob(jobId, async (tx, job) => {
    const existing = await tx.scanResult.findFirst({
      where: { scanJobId: jobId, urlId, checkedAt: { not: null } },
      select: { id: true },
    });
    if (!existing) {
      await tx.scanResult.create({
        data: { ...data, scanJobId: jobId, urlId, checkedAt: new Date() },
      });
    }

    const groups = await tx.scanResult.groupBy({
      by: ["technicalStatus"],
      where: { scanJobId: jobId, checkedAt: { not: null } },
      _count: { _all: true },
    });
    const processedCount = groups.reduce((total, group) => total + group._count._all, 0);
    if (processedCount < job.totalUrls) return;

    const successCount = groups.find((group) => group.technicalStatus === "OPERATIONAL")?._count._all ?? 0;
    const status = groups.some((group) => group.technicalStatus === workerFailure) ? "FAILED" : "COMPLETED";
    await finishJob(tx, job, status, { processedCount, successCount, failedCount: processedCount - successCount });
  });
}

async function recordTerminalTaskFailure(job) {
  if (!job || job.attemptsMade < (job.opts.attempts || 1)) return;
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

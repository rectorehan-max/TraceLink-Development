// Author: Amiel Chavez
// Created date: 20261122
const { createHash } = require("node:crypto");
const prisma = require("./prisma");

// <---- Scoped Scan Cache START ---->
const freshnessMs = 5 * 60 * 1000;
const isHtml = (contentType) => /text\/html|application\/xhtml\+xml/i.test(contentType || "");

async function findCachedOutcome(jobId, normalizedUrl) {
  const job = await prisma.scanJob.findUnique({
    where: { id: jobId },
    select: { retryOfJobId: true, batch: { select: { workspaceId: true, uploadedByUserId: true } } },
  });
  if (!job || job.retryOfJobId !== null) return null;

  const { workspaceId, uploadedByUserId } = job.batch;
  const scope = workspaceId === null ? { workspaceId: null, uploadedByUserId } : { workspaceId };
  const result = await prisma.scanResult.findFirst({
    where: {
      cacheHit: false,
      checkedAt: { gte: new Date(Date.now() - freshnessMs) },
      job: { batch: scope },
      url: {
        normalizedUrl,
        urlFingerprint: createHash("sha256").update(normalizedUrl).digest("hex"),
      },
    },
    orderBy: [{ checkedAt: "desc" }, { id: "desc" }],
    select: {
      technicalStatus: true,
      httpStatusCode: true,
      finalUrl: true,
      redirectCount: true,
      contentType: true,
      job: { select: { scanStatus: true } },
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
        },
      },
    },
  });
  if (result?.technicalStatus !== "OPERATIONAL" || result.job.scanStatus !== "COMPLETED") return null;
  const { job: _sourceJob, pageAnalysis, ...technical } = result;
  if ((isHtml(technical.contentType) && !pageAnalysis) ||
      (pageAnalysis && !["COMPLETED", "INSUFFICIENT_CONTENT"].includes(pageAnalysis.analysisStatus))) {
    return null;
  }

  if (pageAnalysis && pageAnalysis.headings === null) delete pageAnalysis.headings;
  return { ...technical, cacheHit: true, ...(pageAnalysis ? { pageAnalysis: { create: pageAnalysis } } : {}) };
}
// <---- Scoped Scan Cache END ---->

module.exports = { findCachedOutcome, isHtml };

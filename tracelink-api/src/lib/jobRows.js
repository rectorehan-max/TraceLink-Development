const prisma = require("./prisma");

function rowStatus(url, result) {
  if (url.inputStatus === "INVALID") return "INVALID";
  if (url.inputStatus === "DUPLICATE") return "DUPLICATE";
  if (!result) return "PENDING";
  return result.technicalStatus || "UNKNOWN";
}
function parseFilters(query) {
  const status = String(query.status || "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  const q = String(query.q || "").trim().toLowerCase();
  return { status, q };
}

async function getJobRows(jobId, filters = { status: [], q: "" }) {
  const job = await prisma.scanJob.findUnique({
    where: { id: jobId },
    include: {
      batch: {
        include: {
          urls: {
            orderBy: { sourceRowNumber: "asc" },
            include: { results: { where: { scanJobId: jobId }, take: 1 } },
          },
        },
      },
    },
  });
  if (!job) return null;

  const rowNumberById = new Map(job.batch.urls.map((u) => [u.id, u.sourceRowNumber]));

  const allRows = job.batch.urls.map((url) => {
    const result = url.results[0] || null;
    return {
      urlId: url.id,
      rowNumber: url.sourceRowNumber,
      originalUrl: url.originalUrl,
      normalizedUrl: url.normalizedUrl,
      inputStatus: url.inputStatus,
      invalidReason: url.invalidReason,
      duplicateOfRow: url.duplicateOfUrlId ? rowNumberById.get(url.duplicateOfUrlId) ?? null : null,
      status: rowStatus(url, result),
      httpStatus: result?.httpStatusCode ?? null,
      finalUrl: result?.finalUrl ?? null,
      redirectCount: result ? result.redirectCount : null,
      failureType: result?.failureType ?? null,
      failureDetail: result?.failureDetail ?? null,
      responseTimeMs: result?.responseTimeMs ?? null,
      contentType: result?.contentType ?? null,
      checkedAt: result?.checkedAt ?? null,
    };
  });

  const byStatus = {};
  for (const r of allRows) byStatus[r.status] = (byStatus[r.status] || 0) + 1;

  const summary = {
    totalRows: allRows.length,
    validCount: job.batch.validCount,
    invalidCount: job.batch.invalidCount,
    duplicateCount: job.batch.duplicateCount,
    scannedCount: allRows.filter((r) => r.checkedAt).length,
    byStatus,
  };

  const rows = allRows.filter((r) => {
    if (filters.status.length && !filters.status.includes(r.status)) return false;
    if (filters.q) {
      const haystack = [r.originalUrl, r.normalizedUrl, r.finalUrl].filter(Boolean).join(" ").toLowerCase();
      if (!haystack.includes(filters.q)) return false;
    }
    return true;
  });

  return { job, rows, summary };
}

module.exports = { getJobRows, parseFilters };
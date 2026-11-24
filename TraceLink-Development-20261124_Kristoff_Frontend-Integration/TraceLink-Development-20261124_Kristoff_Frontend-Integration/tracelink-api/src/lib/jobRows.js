const prisma = require("./prisma");

// Findings are derived from PAGE_ANALYSIS. They only exist for pages that
// were retrieved and analyzed.
const FINDING_TYPES = [
  "MISSING_TITLE",
  "MISSING_META_DESCRIPTION",
  "MISSING_H1",
  "MULTIPLE_H1",
  "INSUFFICIENT_CONTENT",
  "ANALYSIS_FAILED",
];

function findingsFor(pageAnalysis) {
  if (!pageAnalysis) return [];
  if (pageAnalysis.analysisStatus === "FAILED") return ["ANALYSIS_FAILED"];

  const findings = [];
  const h1Count = pageAnalysis.headings?.counts?.h1 ?? 0;

  if (!pageAnalysis.title) findings.push("MISSING_TITLE");
  if (!pageAnalysis.metaDescription) findings.push("MISSING_META_DESCRIPTION");
  if (h1Count === 0) findings.push("MISSING_H1");
  if (h1Count > 1) findings.push("MULTIPLE_H1");
  if (pageAnalysis.analysisStatus === "INSUFFICIENT_CONTENT") findings.push("INSUFFICIENT_CONTENT");
  return findings;
}

// Builds the combined "status" label for one URL row.
//   INVALID / DUPLICATE  -> excluded at upload, never scanned
//   PENDING              -> valid URL with no scan result yet
//   anything else        -> the technical status from the scan result
function rowStatus(url, result) {
  if (url.inputStatus === "INVALID") return "INVALID";
  if (url.inputStatus === "DUPLICATE") return "DUPLICATE";
  if (!result) return "PENDING";
  return result.technicalStatus || "UNKNOWN";
}

function parseList(value) {
  return String(value || "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
}

// Parses ?status=A,B&finding=C&q=text from the query string.
function parseFilters(query) {
  return {
    status: parseList(query.status),
    finding: parseList(query.finding),
    q: String(query.q || "").trim().toLowerCase(),
  };
}

// Returns { job, rows, summary } or null when the job does not exist.
// `rows` has one entry per row of the uploaded file (valid, invalid and
// duplicate), in file order, with this job's scan result and page analysis
// attached when they exist. Filters apply to `rows` only; `summary` always
// covers the whole job.
//
// options.full = true adds the long fields (text excerpt, content fingerprint).
// The results screen refreshes every second, so it leaves them out.
async function getJobRows(jobId, filters = { status: [], finding: [], q: "" }, options = {}) {
  const job = await prisma.scanJob.findUnique({
    where: { id: jobId },
    include: {
      batch: {
        include: {
          urls: {
            orderBy: { sourceRowNumber: "asc" },
            include: {
              results: {
                where: { scanJobId: jobId },
                take: 1,
                include: { pageAnalysis: true },
              },
            },
          },
        },
      },
    },
  });
  if (!job) return null;

  const rowNumberById = new Map(job.batch.urls.map((u) => [u.id, u.sourceRowNumber]));

  const allRows = job.batch.urls.map((url) => {
    const result = url.results[0] || null;
    const pa = result?.pageAnalysis || null;
    const counts = pa?.headings?.counts || {};

    const row = {
      urlId: url.id,
      resultId: result?.id ?? null, // opens /api/results/:resultId (details, reviews, assignment)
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

      // Page analysis (null / empty when the page was not retrieved)
      analysisStatus: pa?.analysisStatus ?? null,
      pageTitle: pa?.title ?? null,
      metaDescription: pa?.metaDescription ?? null,
      h1Count: pa ? counts.h1 ?? 0 : null,
      h2Count: pa ? counts.h2 ?? 0 : null,
      firstH1: pa?.headings?.h1?.[0] ?? null,
      linkCount: pa?.linkCount ?? null,
      formCount: pa?.formCount ?? null,
      findings: findingsFor(pa),
    };

    if (options.full) {
      row.contentFingerprint = pa?.contentFingerprint ?? null;
      row.textExcerpt = pa?.textExcerpt ?? null;
    }
    return row;
  });

  const byStatus = {};
  const findings = {};
  for (const r of allRows) {
    byStatus[r.status] = (byStatus[r.status] || 0) + 1;
    for (const f of r.findings) findings[f] = (findings[f] || 0) + 1;
  }

  const summary = {
    totalRows: allRows.length,
    validCount: job.batch.validCount,
    invalidCount: job.batch.invalidCount,
    duplicateCount: job.batch.duplicateCount,
    scannedCount: allRows.filter((r) => r.checkedAt).length,
    analyzedCount: allRows.filter((r) => r.analysisStatus).length,
    byStatus,
    findings,
  };

  const rows = allRows.filter((r) => {
    if (filters.status.length && !filters.status.includes(r.status)) return false;
    if (filters.finding.length && !r.findings.some((f) => filters.finding.includes(f))) return false;
    if (filters.q) {
      const haystack = [r.originalUrl, r.normalizedUrl, r.finalUrl, r.pageTitle]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(filters.q)) return false;
    }
    return true;
  });

  return { job, rows, summary };
}

module.exports = { getJobRows, parseFilters, FINDING_TYPES };

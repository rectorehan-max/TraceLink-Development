const ExcelJS = require("exceljs");

const COLUMNS = [
  { header: "Row", key: "rowNumber", width: 7 },
  { header: "Original URL", key: "originalUrl", width: 48 },
  { header: "Normalized URL", key: "normalizedUrl", width: 48 },
  { header: "Effective Status", key: "status", width: 20 },
  { header: "Invalid Reason", key: "invalidReason", width: 30 },
  { header: "Duplicate Of Row", key: "duplicateOfRow", width: 16 },
  { header: "HTTP Status", key: "httpStatus", width: 12 },
  { header: "Redirect Count", key: "redirectCount", width: 14 },
  { header: "Final URL", key: "finalUrl", width: 48 },
  { header: "Failure Type", key: "failureType", width: 20 },
  { header: "Failure Detail", key: "failureDetail", width: 36 },
  { header: "Response Time (ms)", key: "responseTimeMs", width: 18 },
  { header: "Content Type", key: "contentType", width: 28 },
  { header: "Checked At", key: "checkedAt", width: 24 },
  { header: "Page Analysis Status", key: "analysisStatus", width: 22 },
  { header: "Page Title", key: "pageTitle", width: 40 },
  { header: "Meta Description", key: "metaDescription", width: 50 },
  { header: "H1 Count", key: "h1Count", width: 10 },
  { header: "First H1", key: "firstH1", width: 36 },
  { header: "H2 Count", key: "h2Count", width: 10 },
  { header: "Link Count", key: "linkCount", width: 11 },
  { header: "Form Count", key: "formCount", width: 11 },
  { header: "Findings", key: "findingsText", width: 40 },
  // AI-assisted findings (SRS FR-7.1, FR-7.5; added 20261207)
  { header: "AI Evaluation", key: "ai.evaluationStatus", width: 14 },
  { header: "AI Relevance", key: "ai.relevance", width: 14 },
  { header: "AI Quality", key: "ai.quality", width: 12 },
  { header: "AI Keyword Alignment", key: "ai.keywordAlignment", width: 20 },
  { header: "AI Spam Signals", key: "ai.spamSignals", width: 16 },
  { header: "Content Fingerprint", key: "contentFingerprint", width: 30 },
  { header: "Text Excerpt", key: "textExcerpt", width: 60 },
  { header: "Original Status", key: "originalStatus", width: 20 },
  { header: "Review ID", key: "latestReview.id", width: 12 },
  { header: "Review Decision", key: "latestReview.decision", width: 18 },
  { header: "Reviewer ID", key: "latestReview.reviewerId", width: 14 },
  { header: "Reviewed At (UTC)", key: "latestReview.createdAt", width: 25 },
];

function cellValue(row, key) {
  if (key === "findingsText") return (row.findings || []).join("; ");
  if (key.startsWith("ai.")) return row.ai?.[key.slice(3)] ?? "";
  const v = key.startsWith("latestReview.") ? row.latestReview?.[key.slice(13)] : row[key];
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString();
  return v;
}

// Spreadsheet apps run text that starts with = + - @ as a formula. Invalid rows
// keep whatever text the uploader typed, so neutralize those in CSV output.
function csvCell(value) {
  let s = String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function buildCsv(rows) {
  const lines = [COLUMNS.map((c) => csvCell(c.header)).join(",")];
  for (const row of rows) {
    lines.push(COLUMNS.map((c) => csvCell(cellValue(row, c.key))).join(","));
  }
  // BOM so Excel opens UTF-8 correctly; CRLF line endings per RFC 4180.
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

function summaryPairs({ job, rows, summary, filters }) {
  const filterText = [
    filters.status.length ? `Status: ${filters.status.join(", ")}` : null,
    filters.finding.length ? `Finding: ${filters.finding.join(", ")}` : null,
    filters.ai?.length ? `AI: ${filters.ai.join(", ")}` : null,
    filters.q ? `Search: "${filters.q}"` : null,
  ].filter(Boolean).join("; ") || "None (all rows)";

  const pairs = [
    ["Source file", job.batch.sourceFilename],
    ["Batch ID", job.urlBatchId],
    ["Scan job ID", job.id],
    ["Scan status", job.scanStatus],
    ["Scan started", job.startedAt ? job.startedAt.toISOString() : ""],
    ["Scan completed", job.completedAt ? job.completedAt.toISOString() : ""],
    ["Exported at", new Date().toISOString()],
    ["Filters applied", filterText],
    ["Rows in this export", rows.length],
    [],
    ["Rows in source file", summary.totalRows],
    ["Valid URLs", summary.validCount],
    ["Invalid URLs (not scanned)", summary.invalidCount],
    ["Duplicate URLs (not scanned)", summary.duplicateCount],
    ["URLs scanned", summary.scannedCount],
    ["Pages analyzed", summary.analyzedCount],
    [],
    ["Effective status breakdown (whole job)"],
  ];
  Object.keys(summary.byStatus).sort().forEach((k) => pairs.push([k, summary.byStatus[k]]));
  pairs.push([], ["Original status breakdown (whole job)"]);
  Object.keys(summary.byOriginalStatus).sort().forEach((k) => pairs.push([k, summary.byOriginalStatus[k]]));
  pairs.push([], ["Page analysis findings (whole job)"]);
  const findingKeys = Object.keys(summary.findings || {}).sort();
  if (findingKeys.length === 0) pairs.push(["None"]);
  findingKeys.forEach((k) => pairs.push([k, summary.findings[k]]));
  return pairs;
}

async function buildXlsx(data) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "TraceLink";
  wb.created = new Date();

  const summarySheet = wb.addWorksheet("Summary");
  summarySheet.columns = [{ width: 34 }, { width: 44 }];
  summaryPairs(data).forEach((pair) => summarySheet.addRow(pair));
  summarySheet.eachRow((row) => {
    row.getCell(1).font = { bold: true };
    row.getCell(2).alignment = { horizontal: "left" };
  });

  const sheet = wb.addWorksheet("Results", { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = COLUMNS;
  sheet.getRow(1).font = { bold: true };
  data.rows.forEach((row) => {
    const out = {};
    COLUMNS.forEach((c) => (out[c.key] = cellValue(row, c.key)));
    sheet.addRow(out);
  });
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COLUMNS.length } };

  return wb;
}

module.exports = { buildCsv, buildXlsx };

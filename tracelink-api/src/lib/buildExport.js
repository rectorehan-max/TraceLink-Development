const ExcelJS = require("exceljs");

const COLUMNS = [
  { header: "Row", key: "rowNumber", width: 7 },
  { header: "Original URL", key: "originalUrl", width: 48 },
  { header: "Normalized URL", key: "normalizedUrl", width: 48 },
  { header: "Status", key: "status", width: 20 },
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
];

function cellValue(row, key) {
  const v = row[key];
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
    [],
    ["Status breakdown (whole job)"],
  ];
  Object.keys(summary.byStatus).sort().forEach((k) => pairs.push([k, summary.byStatus[k]]));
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
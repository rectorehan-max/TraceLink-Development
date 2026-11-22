// Modified by: Amiel Chavez
// Modified date: 20261122
const { parse } = require("csv-parse/sync");
const ExcelJS = require("exceljs");

// <---- URL Column Detection START ---->
const URL_HEADERS = new Set([
  "url", "urls", "link", "links", "website", "websites",
  "site", "sites", "page", "pages", "address", "domain", "domains",
  "page url", "website url", "original url", "target url",
]);
const OTHER_HEADERS = new Set([
  "id", "name", "title", "description", "keyword", "target keyword", "category",
  "status", "notes", "date", "email",
]);

function detectUrlColumn(records) {
  const first = records.findIndex((row) => row.some((value) => value.trim()));
  if (first === -1) return { column: 0, start: 0 };

  const headers = records[first].map((value) =>
    value.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " "));
  const column = headers.findIndex((value) => URL_HEADERS.has(value));
  if (column !== -1) return { column, start: first + 1 };

  // Preserve legacy first-column uploads when the first row cannot be identified as headers.
  const labels = headers.filter(Boolean);
  if (labels.length && labels.every((value) => OTHER_HEADERS.has(value))) {
    const error = new Error("No URL column found. Use a header such as URL, Link, or Website.");
    error.code = "MISSING_URL_COLUMN";
    throw error;
  }
  return { column: 0, start: 0 };
}
// <---- URL Column Detection END ---->

// ExcelJS cell values can be plain values, hyperlink objects, rich text,
// formulas, etc. Reduce any of them to a plain string.
function cellToString(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    if (value instanceof Date) return value.toISOString();
    if (value.hyperlink) return String(value.hyperlink);
    if (value.text) return String(value.text);
    if (Array.isArray(value.richText)) return value.richText.map((r) => r.text).join("");
    if (value.result !== undefined) return String(value.result);
    return "";
  }
  return String(value);
}

function getExtension(filename) {
  const match = /\.([a-z0-9]+)$/i.exec(filename || "");
  return match ? match[1].toLowerCase() : "";
}

// <---- Uploaded URL Extraction START ---->
// Returns { fileType, rows: [{ rowNumber, raw }] } with 1-based source row numbers.
async function parseUrlFile(file) {
  const ext = getExtension(file.originalname);
  let records;

  if (ext === "csv") {
    records = parse(file.buffer, { columns: false, relax_column_count: true, bom: true });
  } else if (ext === "xlsx") {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(file.buffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) throw new Error("The workbook has no sheets");
    records = Array.from({ length: sheet.rowCount }, (_, index) =>
      sheet.getRow(index + 1).values.slice(1).map(cellToString));
  } else {
    const error = new Error("Unsupported file type. Please upload a .csv or .xlsx file.");
    error.code = "UNSUPPORTED_FILE_TYPE";
    throw error;
  }

  const { column, start } = detectUrlColumn(records);
  const rows = [];
  for (let i = start; i < records.length; i++) {
    const raw = records[i][column]?.trim();
    if (raw) rows.push({ rowNumber: i + 1, raw });
  }
  return { fileType: ext, rows };
}
// <---- Uploaded URL Extraction END ---->

module.exports = { parseUrlFile };

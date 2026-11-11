const { parse } = require("csv-parse/sync");
const ExcelJS = require("exceljs");

// Assumption for this prototype: an uploaded CSV/XLSX contains URLs only,
// one per row in the first column, with an optional header row.
const HEADER_WORDS = new Set([
  "url", "urls", "link", "links", "website", "websites",
  "site", "sites", "page", "pages", "address", "domain", "domains",
]);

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

// Returns { fileType: "csv" | "xlsx", rows: [{ rowNumber, raw }] }
// rowNumber is the 1-based row in the source file, header row included.
async function parseUrlFile(file) {
  const ext = getExtension(file.originalname);
  let cells; // array of first-column strings, in file order

  if (ext === "csv") {
    const records = parse(file.buffer, {
      columns: false,
      relax_column_count: true,
      bom: true,
    });
    cells = records.map((row) => String(row[0] ?? ""));
  } else if (ext === "xlsx") {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(file.buffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) throw new Error("The workbook has no sheets");
    cells = [];
    for (let r = 1; r <= sheet.rowCount; r++) {
      cells.push(cellToString(sheet.getRow(r).getCell(1).value));
    }
  } else {
    const err = new Error("Unsupported file type. Please upload a .csv or .xlsx file.");
    err.code = "UNSUPPORTED_FILE_TYPE";
    throw err;
  }

  const rows = [];
  cells.forEach((value, index) => {
    const raw = value.trim();
    if (!raw) return; // skip blank rows
    rows.push({ rowNumber: index + 1, raw });
  });

  // Drop a header row if the first non-empty cell is a known header word.
  if (rows.length > 0 && HEADER_WORDS.has(rows[0].raw.toLowerCase())) {
    rows.shift();
  }

  return { fileType: ext, rows };
}

module.exports = { parseUrlFile };

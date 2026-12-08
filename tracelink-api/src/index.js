require("dotenv").config();
const express = require("express");
const cors = require("cors");
const batchRoutes = require("./routes/batches");
const scanRoutes = require("./routes/scan");
const authRoutes = require("./routes/auth");
const workspaceRoutes = require("./routes/workspaces");
const supportRoutes = require("./routes/support");
const operationsRoutes = require("./routes/operations");
const { requestContext } = require("./lib/requestContext");
const { logEvent } = require("./lib/logger");
const logsRoutes = require("./routes/logs");
const cacheRoutes = require("./routes/cache");
const adminRoutes = require("./routes/admin");

const app = express();
app.use(cors());
app.use(requestContext);
app.use(express.json());
app.use("/api", batchRoutes)
app.use("/api", scanRoutes);
app.use("/api", authRoutes);
app.use("/api", workspaceRoutes);
app.use("/api", supportRoutes);
app.use("/api", operationsRoutes);
app.use("/api", logsRoutes);
app.use("/api", cacheRoutes);
app.use("/api", adminRoutes);

app.get("/health", (req, res) => res.json({ status: "ok"}));

// <---- JSON Errors START ---->
// Created date: 20261207
// SRS Appendix D acceptance check: oversized uploads, malformed JSON and
// unexpected errors answer with a usable JSON error and never a stack trace.
// The full error stays in the server console and system_events.
app.use("/api", (req, res) => res.status(404).json({ error: "This API route doesn't exist", code: "ROUTE_NOT_FOUND", correlationId: res.locals.correlationId }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "The request body isn't valid JSON", code: "INVALID_JSON", correlationId: res.locals.correlationId });
  if (err.type === "entity.too.large") return res.status(413).json({ error: "The request body is too large", code: "BODY_TOO_LARGE", correlationId: res.locals.correlationId });
  if (err.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "The file is larger than 10 MB. Split it into smaller files.", code: "FILE_TOO_LARGE", correlationId: res.locals.correlationId });
  if (err.name === "MulterError") return res.status(400).json({ error: "The upload couldn't be read. Send one CSV or XLSX file in the field named file.", code: "INVALID_UPLOAD", correlationId: res.locals.correlationId });

  console.error(err);
  logEvent("system_events", {
    event_type: "UNHANDLED_ERROR",
    severity: "ERROR",
    source_service: "api",
    action: `${req.method} ${req.baseUrl}${req.path}`,
    status: "FAILURE",
    correlation_id: res.locals.correlationId,
    message: String(err.message || err).slice(0, 500),
  });
  if (res.headersSent) return undefined;
  return res.status(err.status && err.status < 500 ? err.status : 500).json({
    error: "Something went wrong on the server. Try again; if it keeps happening, contact support.",
    code: "REQUEST_FAILED",
    correlationId: res.locals.correlationId,
  });
});
// <---- JSON Errors END ---->

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`TraceLink API listening on port ${PORT}`);
    logEvent("system_events", {
        event_type: "SERVICE_STARTED",
        severity: "INFO",
        source_service: "api",
        action: "START",
        status: "SUCCESS",
        message: `API listening on port ${PORT}`,
    });
});
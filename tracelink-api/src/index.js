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

app.get("/health", (req, res) => res.json({ status: "ok"}));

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
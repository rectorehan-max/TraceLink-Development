// Author: Rehan Recto
// Created date: 20261203
// Read-only API behind the Logs screen. The browser never talks to MongoDB:
// it asks these routes, which read the four structured log collections.
const express = require("express");
const { requireAccount, requireInternalRole } = require("../lib/accountSession");
const { getDb, loggingEnabled } = require("../lib/logger");

const router = express.Router();

// <---- Log Access Rules START ---->
// Operators and administrators read operational logs. Security events
// (US-ADM-11) are for administrators only.
const OPERATIONAL_ROLES = ["ADMIN", "OPERATOR"];
const COLLECTIONS = {
  system_events: {
    roles: OPERATIONAL_ROLES,
    filters: ["event_type", "severity", "source_service", "status"],
    ids: ["scan_job_id", "actor_user_id", "workspace_id"],
    search: ["message", "action", "event_type", "correlation_id"],
    attention: { severity: { $in: ["WARNING", "ERROR"] } },
  },
  processing_events: {
    roles: OPERATIONAL_ROLES,
    filters: ["event_type", "status", "failure_type"],
    ids: ["scan_job_id", "url_id"],
    search: ["failure_message", "event_type", "worker_id", "url_fingerprint"],
    attention: { status: { $in: ["FAILED", "RETRYING"] } },
  },
  security_events: {
    roles: ["ADMIN"],
    filters: ["event_type", "severity", "status"],
    ids: ["actor_user_id", "workspace_id"],
    search: ["reason", "action", "event_type", "correlation_id"],
    attention: { status: { $in: ["FAILURE", "DENIED"] } },
  },
  ai_operation_events: {
    roles: OPERATIONAL_ROLES,
    filters: ["request_status", "provider", "model"],
    ids: ["scan_result_id", "page_analysis_id"],
    search: ["error_message", "error_type", "provider", "model", "correlation_id"],
    attention: { request_status: "FAILED" },
  },
};
const ALL_INTERNAL = ["ADMIN", "OPERATOR"];

function canRead(account, name) {
  return COLLECTIONS[name].roles.includes(account.internalRole);
}
// <---- Log Access Rules END ---->

// <---- Log Query Helpers START ---->
const DAY_MS = 24 * 60 * 60 * 1000;
const QUERY_TIMEOUT_MS = 5000;
const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;

// Query-string values arrive as strings, arrays or objects; only plain
// strings are accepted so a caller cannot smuggle in a MongoDB operator.
function text(value, max = 100) {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, max) : undefined;
}

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function dateValue(value) {
  const raw = text(value, 40);
  const date = raw ? new Date(raw) : null;
  return date && !Number.isNaN(date.getTime()) ? date : undefined;
}

function buildQuery(name, params) {
  const rules = COLLECTIONS[name];
  const query = {};

  for (const field of [...rules.filters, ...rules.ids]) {
    const value = text(params[field]);
    if (value !== undefined) query[field] = value;
  }

  const from = dateValue(params.from);
  const to = dateValue(params.to);
  if (from || to) query.timestamp = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };

  const search = text(params.q, 80);
  if (search) {
    const pattern = new RegExp(escapeRegex(search), "i");
    query.$or = rules.search.map((field) => ({ [field]: pattern }));
  }

  const before = text(params.before, 24);
  if (before) {
    const { ObjectId } = require("mongodb");
    if (!ObjectId.isValid(before) || before.length !== 24) return { error: "Invalid cursor" };
    query._id = { $lt: new ObjectId(before) };
  }
  return { query };
}

function toEvent(doc) {
  const { _id, ...rest } = doc;
  return { id: String(_id), ...rest };
}

// Tells the screen why there is nothing to show, instead of failing.
async function openDb(res) {
  if (!loggingEnabled()) {
    res.json({ configured: false, connected: false });
    return null;
  }
  const db = await getDb();
  if (!db) {
    res.json({ configured: true, connected: false });
    return null;
  }
  return db;
}
// <---- Log Query Helpers END ---->

// <---- Log Routes START ---->
// Counts for the last 24 hours, so the screen can show where to look first.
router.get("/logs/summary", requireAccount, requireInternalRole(...ALL_INTERNAL), async (_req, res) => {
  try {
    const db = await openDb(res);
    if (!db) return undefined;
    const account = res.locals.account;
    const since = new Date(Date.now() - DAY_MS);
    const collections = {};

    for (const name of Object.keys(COLLECTIONS)) {
      if (!canRead(account, name)) continue;
      const collection = db.collection(name);
      const recent = { timestamp: { $gte: since } };
      const [last24h, attention, eventTypes] = await Promise.all([
        collection.countDocuments(recent, { maxTimeMS: QUERY_TIMEOUT_MS }),
        collection.countDocuments({ ...recent, ...COLLECTIONS[name].attention }, { maxTimeMS: QUERY_TIMEOUT_MS }),
        collection.distinct(name === "ai_operation_events" ? "request_status" : "event_type", {}, { maxTimeMS: QUERY_TIMEOUT_MS }),
      ]);
      collections[name] = { last24h, attention, options: eventTypes.sort() };
    }
    const retentionDays = Number(process.env.LOG_RETENTION_DAYS) > 0 ? Number(process.env.LOG_RETENTION_DAYS) : 90;
    return res.json({ configured: true, connected: true, retentionDays, collections });
  } catch (error) {
    console.error("Log summary failed:", error.message);
    return res.status(500).json({ error: "The logs couldn't be read." });
  }
});

router.get(
  "/logs/:collection",
  requireAccount,
  requireInternalRole(...ALL_INTERNAL),
  async (req, res) => {
    const name = req.params.collection;
    if (!Object.hasOwn(COLLECTIONS, name)) return res.status(404).json({ error: "Unknown log collection" });
    if (!canRead(res.locals.account, name)) {
      return res.status(403).json({ error: "These logs are for administrator accounts." });
    }

    const built = buildQuery(name, req.query);
    if (built.error) return res.status(400).json({ error: built.error });

    const requested = Number.parseInt(text(req.query.limit, 4) ?? "", 10);
    const limit = Number.isInteger(requested) ? Math.min(Math.max(requested, 1), MAX_LIMIT) : DEFAULT_LIMIT;

    try {
      const db = await openDb(res);
      if (!db) return undefined;
      const docs = await db
        .collection(name)
        .find(built.query)
        .sort({ _id: -1 })
        .limit(limit + 1)
        .maxTimeMS(QUERY_TIMEOUT_MS)
        .toArray();
      const page = docs.slice(0, limit).map(toEvent);
      return res.json({
        configured: true,
        connected: true,
        events: page,
        nextBefore: docs.length > limit ? page[page.length - 1].id : null,
      });
    } catch (error) {
      console.error(`Log read failed (${name}):`, error.message);
      return res.status(500).json({ error: "The logs couldn't be read." });
    }
  }
);
// <---- Log Routes END ---->

module.exports = router;
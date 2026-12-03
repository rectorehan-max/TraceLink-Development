// Created date: 20261201
// Structured logging to MongoDB. Field names follow Figure 15 of the paper
// (NoSQL Structured Logging Data Model): system_events, processing_events,
// security_events and ai_operation_events.
//
// Rules this module enforces:
//   - Logging never breaks the app: every function swallows its own errors.
//   - If MONGODB_URI is not set, logging is simply switched off.
//   - Passwords, tokens, API keys and URL query strings never reach the logs.
const { createHmac } = require("node:crypto");

// <---- Structured Log Model START ---->
const SCHEMAS = {
  system_events: {
    required: ["event_type", "severity", "source_service"],
    strings: ["event_type", "severity", "source_service", "action", "status", "correlation_id", "message"],
    ids: ["actor_user_id", "workspace_id", "scan_job_id"],
    integers: [],
    decimals: [],
  },
  processing_events: {
    required: ["event_type", "scan_job_id", "status"],
    strings: ["event_type", "status", "url_fingerprint", "worker_id", "failure_type", "failure_message"],
    ids: ["scan_job_id", "url_id"],
    integers: ["duration_ms", "retry_count"],
    decimals: [],
  },
  security_events: {
    required: ["event_type", "severity", "status"],
    strings: ["event_type", "severity", "source_ip", "user_agent", "action", "status", "reason", "correlation_id"],
    ids: ["actor_user_id", "workspace_id"],
    integers: [],
    decimals: [],
  },
  ai_operation_events: {
    required: ["provider", "model", "request_status"],
    strings: ["provider", "model", "request_status", "error_type", "error_message", "correlation_id"],
    ids: ["scan_result_id", "page_analysis_id"],
    integers: ["latency_ms", "token_input", "token_output", "retry_count"],
    decimals: ["estimated_cost"],
  },
};

// Extra indexes per collection. Every collection also gets a timestamp index
// that deletes old events automatically (see LOG_RETENTION_DAYS).
const EXTRA_INDEXES = {
  system_events: [{ event_type: 1, timestamp: -1 }],
  processing_events: [{ scan_job_id: 1, timestamp: -1 }],
  security_events: [{ actor_user_id: 1, timestamp: -1 }, { event_type: 1, timestamp: -1 }],
  ai_operation_events: [{ scan_result_id: 1, timestamp: -1 }],
};

const LONG_TEXT_FIELDS = new Set(["message", "failure_message", "error_message"]);
const SECRET_KEY = /pass(word)?|token|secret|authorization|cookie|api[-_]?key|credential|hash/i;

// Removes the query string and fragment from any URL inside a piece of text.
function scrubText(text) {
  return text.replace(/(https?:\/\/[^\s?#]+)[?#]\S*/gi, "$1");
}

function cleanString(value, max) {
  if (value === undefined || value === null) return undefined;
  const text = scrubText(String(value)).replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  return text ? text.slice(0, max) : undefined;
}

function sanitizeMetadata(value, depth = 0) {
  if (value === null || value === undefined) return undefined;
  if (typeof value === "string") return cleanString(value, 500);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Date) return value;
  if (depth >= 4) return undefined;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeMetadata(item, depth + 1)).filter((item) => item !== undefined);
  }
  if (typeof value === "object") {
    const out = {};
    for (const [key, inner] of Object.entries(value).slice(0, 30)) {
      out[key] = SECRET_KEY.test(key) ? "[REDACTED]" : sanitizeMetadata(inner, depth + 1);
      if (out[key] === undefined) delete out[key];
    }
    return Object.keys(out).length ? out : undefined;
  }
  return undefined;
}

// Turns loose input into a document that matches the collection's fields.
// Unknown fields are dropped. Returns null when a required field is missing.
function buildEvent(collection, input) {
  const schema = SCHEMAS[collection];
  if (!schema || !input || typeof input !== "object") return null;

  const doc = { timestamp: new Date() };
  for (const field of schema.strings) {
    const value = cleanString(input[field], LONG_TEXT_FIELDS.has(field) ? 1000 : 300);
    if (value !== undefined) doc[field] = value;
  }
  for (const field of schema.ids) {
    if (input[field] !== undefined && input[field] !== null) doc[field] = String(input[field]).slice(0, 64);
  }
  for (const field of schema.integers) {
    const value = Number(input[field]);
    if (input[field] !== undefined && input[field] !== null && Number.isFinite(value)) doc[field] = Math.round(value);
  }
  for (const field of schema.decimals) {
    const value = Number(input[field]);
    if (input[field] !== undefined && input[field] !== null && Number.isFinite(value)) doc[field] = value;
  }

  for (const field of schema.required) {
    if (doc[field] === undefined) {
      console.error(`Log event dropped (${collection}): missing ${field}`);
      return null;
    }
  }
  const metadata = sanitizeMetadata(input.metadata);
  if (metadata !== undefined) doc.metadata = metadata;
  return doc;
}
// <---- Structured Log Model END ---->

// <---- MongoDB Connection START ---->
const RETRY_AFTER_MS = 30 * 1000;
let dbPromise = null;
let nextAttemptAt = 0;
let warnedDisabled = false;
let testDb = null; // set only by tests

function loggingEnabled() {
  return Boolean(process.env.MONGODB_URI) && process.env.LOG_TO_MONGODB !== "false";
}

async function ensureIndexes(db) {
  const days = Number(process.env.LOG_RETENTION_DAYS) > 0 ? Number(process.env.LOG_RETENTION_DAYS) : 90;
  const expireAfterSeconds = Math.round(days * 24 * 60 * 60);
  for (const name of Object.keys(SCHEMAS)) {
    const collection = db.collection(name);
    try {
      await collection.createIndex({ timestamp: 1 }, { name: "timestamp_ttl", expireAfterSeconds });
    } catch (error) {
      if (error.code === 85 || error.code === 86) {
        // The retention period changed since the index was created.
        await db.command({ collMod: name, index: { name: "timestamp_ttl", expireAfterSeconds } }).catch(() => {});
      } else {
        console.error(`Could not create the timestamp index on ${name}:`, error.message);
      }
    }
    for (const keys of EXTRA_INDEXES[name]) {
      await collection.createIndex(keys).catch((error) => {
        console.error(`Could not create an index on ${name}:`, error.message);
      });
    }
  }
}

async function connect() {
  const { MongoClient } = require("mongodb");
  const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000, appName: "tracelink" });
  await client.connect();
  const db = client.db(process.env.MONGODB_DB_NAME || "tracelink_logs");
  await ensureIndexes(db);
  return { db, client };
}

let connection = null;

async function getDb() {
  if (testDb) return testDb;
  if (!loggingEnabled()) {
    if (!warnedDisabled) {
      warnedDisabled = true;
      console.warn("MongoDB logging is off (MONGODB_URI is not set).");
    }
    return null;
  }
  if (dbPromise) return (await dbPromise)?.db ?? null;
  if (Date.now() < nextAttemptAt) return null;

  dbPromise = connect().catch((error) => {
    console.error("MongoDB logging could not connect:", error.message);
    dbPromise = null;
    nextAttemptAt = Date.now() + RETRY_AFTER_MS;
    return null;
  });
  connection = await dbPromise;
  return connection?.db ?? null;
}

async function closeLogger() {
  const current = connection;
  connection = null;
  dbPromise = null;
  await current?.client.close().catch(() => {});
}
// <---- MongoDB Connection END ---->

// <---- Log Writing START ---->
// Fire and forget: call it without await so a slow or unreachable MongoDB never
// delays a request. It never throws.
async function logEvent(collection, input) {
  try {
    const doc = buildEvent(collection, input);
    if (!doc) return;
    const db = await getDb();
    if (!db) return;
    await db.collection(collection).insertOne(doc);
  } catch (error) {
    console.error(`Log write failed (${collection}):`, error.message);
  }
}

// Request details shared by API events.
function requestFields(req, res) {
  return {
    correlation_id: res?.locals?.correlationId,
    source_ip: req?.ip,
    user_agent: req?.get ? req.get("user-agent") : undefined,
  };
}

// Security event for an API request. Actor and workspace come from the request
// when the sign-in or workspace check has already filled them in.
function logSecurity(req, res, fields) {
  return logEvent("security_events", {
    severity: "INFO",
    status: "SUCCESS",
    ...requestFields(req, res),
    actor_user_id: res?.locals?.account?.id,
    workspace_id: res?.locals?.workspaceId,
    ...fields,
  });
}

// Lets noisy events (like rejected sessions) be written once per window.
const seen = new Map();
function firstInWindow(key, windowMs = 60 * 1000) {
  const now = Date.now();
  if (seen.size > 1000) {
    for (const [k, until] of seen) if (until <= now) seen.delete(k);
    if (seen.size > 1000) seen.clear();
  }
  if ((seen.get(key) ?? 0) > now) return false;
  seen.set(key, now + windowMs);
  return true;
}

// "/api/workspaces/3/members" style path of the current request, without the
// query string.
function routeOf(req) {
  return `${req?.baseUrl ?? ""}${req?.path ?? ""}`;
}

// A keyed hash of an email, so repeated attempts on one account can be spotted
// without storing the address itself. Set LOG_HASH_SECRET to make it unguessable.
function emailFingerprint(email) {
  return createHmac("sha256", process.env.LOG_HASH_SECRET || "tracelink-log")
    .update(String(email).trim().toLowerCase())
    .digest("hex")
    .slice(0, 16);
}
// <---- Log Writing END ---->

function useTestDb(db) {
  testDb = db;
}

// <---- Log Reading START ---->
// Modified by: Rehan Recto
// Modified date: 20261203
// Used by the Logs screen's API (routes/logs.js).
const LOG_COLLECTIONS = Object.keys(SCHEMAS);
// <---- Log Reading END ---->

module.exports = {
  LOG_COLLECTIONS,
  buildEvent,
  closeLogger,
  emailFingerprint,
  firstInWindow,
  getDb,
  loggingEnabled,
  logEvent,
  logSecurity,
  routeOf,
  useTestDb,
};
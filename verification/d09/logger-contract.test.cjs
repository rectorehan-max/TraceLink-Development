const test = require("node:test");
const assert = require("node:assert/strict");
const { buildEvent, LOG_COLLECTIONS, logEvent, useTestDb, loggingEnabled } = require("../../tracelink-api/src/lib/logger");

test("all four documented collection contracts accept their required fields", () => {
  const inputs = {
    system_events: { event_type: "START", severity: "INFO", source_service: "api" },
    processing_events: { event_type: "CHECKED", scan_job_id: 7, status: "SUCCESS" },
    security_events: { event_type: "LOGIN", severity: "INFO", status: "SUCCESS" },
    ai_operation_events: { provider: "mock", model: "fixture", request_status: "SUCCESS" },
  };
  assert.deepEqual(Object.keys(inputs), LOG_COLLECTIONS);
  for (const [name, fields] of Object.entries(inputs)) {
    const event = buildEvent(name, { ...fields, unknown: "drop me" });
    assert.ok(event.timestamp instanceof Date);
    assert.equal(event.unknown, undefined);
  }
  assert.equal(buildEvent("processing_events", { event_type: "CHECKED", status: "SUCCESS" }), null);
});

test("event metadata is sanitized before optional persistence", async () => {
  const stored = [];
  useTestDb({ collection: name => ({ insertOne: async event => stored.push([name, event]) }) });
  try {
    await logEvent("security_events", {
      event_type: "LOGIN", severity: "INFO", status: "SUCCESS", actor_user_id: 4,
      metadata: { api_key: "fixture-only", url: "https://example.test/link?fixture=1#fragment" },
    });
    assert.equal(stored[0][0], "security_events");
    assert.equal(stored[0][1].actor_user_id, "4");
    assert.deepEqual(stored[0][1].metadata, { api_key: "[REDACTED]", url: "https://example.test/link" });
  } finally {
    useTestDb(null);
  }
});

test("optional logging disables writes when configured off", async () => {
  process.env.LOG_TO_MONGODB = "false";
  assert.equal(loggingEnabled(), false);
  await logEvent("system_events", { event_type: "START", severity: "INFO", source_service: "api" });
});

// Created date: 20261201
// Gives every API request a correlation ID so the events it causes can be tied
// together in the logs. A caller may send its own X-Request-Id header.
const { randomUUID } = require("node:crypto");

function requestContext(req, res, next) {
  const incoming = req.get("x-request-id") ?? "";
  const correlationId = /^[A-Za-z0-9_-]{8,64}$/.test(incoming) ? incoming : randomUUID();
  res.locals.correlationId = correlationId;
  res.set("X-Request-Id", correlationId);
  return next();
}

module.exports = { requestContext };
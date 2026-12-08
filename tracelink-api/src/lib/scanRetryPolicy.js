const transientHttpStatuses = new Set([429, 502, 503, 504]);
const transientFailures = new Set(["TIMEOUT", "NETWORK_ERROR"]);

function isRetryableOutcome(outcome) {
  return transientHttpStatuses.has(outcome.httpStatusCode) || transientFailures.has(outcome.failureType);
}

// Any usable current cache entry is filtered out before applying this policy.
function needsRevalidation(result, sourceFailed) {
  if (!result) return sourceFailed;
  return result.technicalStatus === "OPERATIONAL" ||
    result.failureType === "WORKER_TASK_FAILED" ||
    isRetryableOutcome(result);
}

module.exports = { isRetryableOutcome, needsRevalidation };

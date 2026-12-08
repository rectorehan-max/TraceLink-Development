if (require.main === module) require("dotenv").config();
const { Worker } = require("bullmq");
const IORedis = require("ioredis");
const { recordScanOutcome, recordTerminalTaskFailure } = require("./lib/scanOutcomes");
const { analyzeHtml } = require("./lib/analyzePage");
const { evaluateEligiblePage } = require("./lib/evaluatePage");
const os = require("node:os");
const { createHash } = require("node:crypto");
const { firstInWindow, logEvent } = require("./lib/logger");
const prisma = require("./lib/prisma");
const { loadCachedOutcome, isHtml } = require("./lib/scanCache");
const { blockedReason } = require("./lib/urlGuard");
const { isRetryableOutcome } = require("./lib/scanRetryPolicy");

const TIMEOUT_MS = 10000; // 10 seconds
const MAX_REDIRECTS = 10;
const MAX_HTML_BYTES = 2 * 1024 * 1024; // read at most 2 MB of a page
const WORKER_ID = `${os.hostname()}:${process.pid}`;

// Turns an HTTP status code into the rubric categories we care about.
function classifyStatus(status) {
  if (status >= 200 && status < 300) return "OPERATIONAL";
  if (status === 401 || status === 403) return "RESTRICTED";
  if (status === 404) return "BROKEN";
  if (status === 429) return "RATE_LIMITED"; // SRS FR-4.4 (added 20261207)
  if (status >= 400 && status < 500) return "CLIENT_ERROR";
  if (status >= 500) return "SERVER_ERROR";
  return "UNKNOWN";
}



// Reads a response body as text, stopping once `maxBytes` have been read.
async function readBodyLimited(response, maxBytes) {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;

  while (received < maxBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
  }
  await reader.cancel().catch(() => {}); // stop downloading anything beyond the limit

  const bytes = Buffer.concat(chunks).subarray(0, maxBytes);
  const charset = /charset=([^;\s]+)/i.exec(response.headers.get("content-type") || "")?.[1];
  try {
    return new TextDecoder(charset || "utf-8").decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes); // unknown charset label
  }
}

// Manually follows redirects ourselves (instead of letting fetch do it
// silently) so we can actually count how many hops happened and report
// the true final URL — both fields our schema stores.
async function checkUrl(url) {
  let currentUrl = url;
  let redirectCount = 0;
  const startedAt = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    while (redirectCount <= MAX_REDIRECTS) {
      // SRS S10: never request private or local addresses, including redirect targets.
      const blocked = await blockedReason(currentUrl);
      if (blocked) {
        clearTimeout(timeout);
        return {
          httpStatus: null,
          statusLabel: "RESTRICTED",
          finalUrl: currentUrl,
          redirectCount,
          errorType: "PRIVATE_ADDRESS_BLOCKED",
          errorDetail: blocked,
          responseTimeMs: Date.now() - startedAt,
          contentType: null,
        };
      }
      const response = await fetch(currentUrl, {
        redirect: "manual",
        signal: controller.signal,
      });

      // 3xx status with a Location header means "keep following"
      if ([301, 302, 303, 307, 308].includes(response.status) && response.headers.get("location")) {
        await response.body?.cancel().catch(() => {}); // not the final page; discard its body
        redirectCount++;
        currentUrl = new URL(response.headers.get("location"), currentUrl).toString();
        continue;
      }

      const contentType = response.headers.get("content-type") || "";

      // Retrieve the page only when it is accessible HTML. A failure while
      // reading the body must not change the technical result, so it is caught here.
      let html = null;
      if (response.status >= 200 && response.status < 300 && isHtml(contentType)) {
        try {
          html = await readBodyLimited(response, MAX_HTML_BYTES);
        } catch {
          html = null;
        }
      } else {
        await response.body?.cancel().catch(() => {});
      }

      clearTimeout(timeout);
      return {
        html,
        httpStatus: response.status,
        statusLabel: classifyStatus(response.status),
        finalUrl: currentUrl,
        redirectCount,
        errorType: null,
        errorDetail: null,
        responseTimeMs: Date.now() - startedAt,
        contentType: contentType.slice(0, 120) || null,
      };
    }

    clearTimeout(timeout);
    return {
      httpStatus: null,
      statusLabel: "TOO_MANY_REDIRECTS",
      finalUrl: currentUrl,
      redirectCount,
      errorType: "TOO_MANY_REDIRECTS",
      errorDetail: `More than ${MAX_REDIRECTS} redirects`,
      responseTimeMs: Date.now() - startedAt,
      contentType: null,
    };
  } catch (err) {
    clearTimeout(timeout);
    const errorType = err.name === "AbortError" ? "TIMEOUT" : "NETWORK_ERROR";
    return {
      httpStatus: null,
      statusLabel: errorType,
      finalUrl: currentUrl,
      redirectCount,
      errorType,
      errorDetail: String(err.message || err).slice(0, 500),
      responseTimeMs: Date.now() - startedAt,
      contentType: null,
    };
  }
}

// <---- Fresh Scan Outcome START ---->
// Modified by: Amiel Chavez
// Modified date: 20261122
async function fetchScanOutcome(url) {
  console.log(`Checking: ${url}`);
  const result = await checkUrl(url);
  let pageAnalysis;
  if (result.html !== null && result.html !== undefined) {
    try {
      pageAnalysis = { create: analyzeHtml(result.html) };
    } catch (err) {
      console.error(`Page analysis failed for ${url}:`, err.message);
      pageAnalysis = { create: { analysisStatus: "FAILED" } };
    }
  }
  return {
    technicalStatus: result.statusLabel,
    httpStatusCode: result.httpStatus,
    finalUrl: result.finalUrl,
    redirectCount: result.redirectCount,
    failureType: result.errorType,
    failureDetail: result.errorDetail,
    responseTimeMs: result.responseTimeMs,
    contentType: result.contentType,
    ...(pageAnalysis ? { pageAnalysis } : {}),
  };
}
// <---- Fresh Scan Outcome END ---->

// <---- Transient URL Retry Policy START ---->
// Modified by: Amiel Chavez
// Modified date: 20261122
class TransientUrlError extends Error {}
// <---- Transient URL Retry Policy END ---->

// <---- Processing Event Logging START ---->
// Modified by: Rehan Recto
// Modified date: 20261202
// Events go to the processing_events collection. The URL is logged as a
// fingerprint, never as the raw address.
const urlFingerprint = (url) => createHash("sha256").update(String(url)).digest("hex");

function logProcessing(job, fields) {
  const { jobId, urlId, url, correlationId } = job.data;
  logEvent("processing_events", {
    scan_job_id: jobId,
    url_id: urlId,
    url_fingerprint: urlFingerprint(url),
    worker_id: WORKER_ID,
    ...fields,
    metadata: { ...fields.metadata, correlation_id: correlationId },
  });
}

// Writes one ai_operation_events document for an evaluation that was attempted.
// It runs after the result is saved, because the scan result and page analysis
// IDs only exist from that point on.
async function logAiOperation(job, evaluation, report, latencyMs, cacheHit) {
  const { jobId, urlId, correlationId } = job.data;
  let saved = null;
  try {
    saved = await prisma.pageAnalysis.findFirst({
      where: { scanResult: { scanJobId: jobId, urlId } },
      select: { id: true, scanResultId: true },
    });
  } catch (error) {
    console.error("Could not look up IDs for the AI log:", error.message);
  }

  const failed = evaluation.evaluationStatus !== "COMPLETED";
  logEvent("ai_operation_events", {
    scan_result_id: saved?.scanResultId,
    page_analysis_id: saved?.id,
    provider: evaluation.provider,
    model: evaluation.model,
    request_status: evaluation.evaluationStatus,
    latency_ms: latencyMs,
    retry_count: 0,
    error_type: failed ? report.error?.name ?? "EvaluationError" : undefined,
    error_message: failed ? report.error?.message ?? "The evaluator did not return a usable result." : undefined,
    correlation_id: correlationId,
    metadata: { scan_job_id: jobId, url_id: urlId, from_cache: cacheHit },
  });
}
// <---- Processing Event Logging END ---->

async function processScanTask(job) {
  const { jobId, urlId, url, targetKeyword } = job.data;
  // A late or redelivered task must not act on a failed submission or a saved row.
  const active = await prisma.scanJob.findFirst({
    where: {
      id: jobId, scanStatus: "PROCESSING",
      results: { none: { urlId, checkedAt: { not: null } } },
    },
    select: { selectedUrlIds: true },
  });
  if (!active || (active.selectedUrlIds.length && !active.selectedUrlIds.includes(urlId))) return;
  const startedAt = Date.now();
  // A fresh cache record saves the fetch and page analysis. The AI step only
  // runs when there is no usable stored evaluation (see scanCache.js).
  const cachedHit = await loadCachedOutcome(jobId, url, targetKeyword);
  const cached = cachedHit?.outcome ?? null;
  const outcome = cached ?? (await fetchScanOutcome(url));
  const details = {
    technical_status: outcome.technicalStatus,
    http_status: outcome.httpStatusCode,
    redirect_count: outcome.redirectCount,
    response_time_ms: outcome.responseTimeMs,
  };
  // Let BullMQ delay intermediate attempts. Persist the final HTTP or network outcome.
  if (isRetryableOutcome(outcome) && job.attemptsMade + 1 < (job.opts.attempts || 1)) {
    logProcessing(job, {
      event_type: "URL_CHECK_RETRY",
      status: "RETRYING",
      duration_ms: Date.now() - startedAt,
      retry_count: job.attemptsMade + 1,
      failure_type: outcome.failureType ?? `HTTP_${outcome.httpStatusCode}`,
      failure_message: outcome.failureDetail,
      metadata: { ...details, max_attempts: job.opts.attempts || 1 },
    });
    throw new TransientUrlError("Temporary URL check failure");
  }

  // <---- AI Evaluation Persistence START ---->
  const evaluationReport = {};
  const evaluationStartedAt = Date.now();
  const needsEvaluation = !cached || cachedHit.needsEvaluation;
  const evaluation = needsEvaluation
    ? await evaluateEligiblePage(outcome.pageAnalysis?.create, targetKeyword, evaluationReport)
    : null;
  const evaluationLatencyMs = Date.now() - evaluationStartedAt;
  if (evaluation) outcome.pageAnalysis.create.aiEvaluation = { create: evaluation };
  // <---- AI Evaluation Persistence END ---->

  await recordScanOutcome(jobId, urlId, outcome);
  if (evaluation) await logAiOperation(job, evaluation, evaluationReport, evaluationLatencyMs, Boolean(cached));

  if (outcome.pageAnalysis?.create?.analysisStatus === "FAILED") {
    logProcessing(job, {
      event_type: "PAGE_ANALYSIS_FAILED",
      status: "FAILED",
      failure_type: "PAGE_ANALYSIS_FAILED",
      failure_message: "The page was retrieved but its structure could not be analyzed.",
      metadata: details,
    });
  }
  logProcessing(job, {
    event_type: cached ? "CACHE_HIT" : "URL_CHECKED",
    status: "COMPLETED",
    duration_ms: Date.now() - startedAt,
    retry_count: job.attemptsMade,
    failure_type: outcome.failureType,
    failure_message: outcome.failureDetail,
    metadata: details,
  });
}

function startWorker() {
  const connection = new IORedis(process.env.REDIS_URL, {
    maxRetriesPerRequest: null,
  });

  const worker = new Worker(
    "url-scan",
    processScanTask,
    {
      connection,
      concurrency: 5,
      settings: {
        backoffStrategy: (attemptsMade, type, error) =>
          type === "transient-url" && error instanceof TransientUrlError ? 500 * 2 ** (attemptsMade - 1) : -1,
      },
    }
  );

  worker.on("completed", (job) => console.log(`✅ Job ${job.id} done`));
  worker.on("failed", (job, err) => {
    if (err instanceof TransientUrlError) return;
    console.error(`Worker task ${job?.id ?? "unknown"} failed:`, err.message);
    if (job?.data?.jobId) {
      logProcessing(job, {
        event_type: "URL_CHECK_FAILED",
        status: "FAILED",
        retry_count: job.attemptsMade,
        failure_type: "WORKER_TASK_FAILED",
        failure_message: err.message,
      });
    }
    recordTerminalTaskFailure(job).catch(() => {
      console.error(`Could not record failure for worker task ${job?.id ?? "unknown"}`);
    });
  });

  // Connection problems (for example Redis being unreachable) arrive here. Keep
  // the console message, and write at most one system event a minute.
  worker.on("error", (err) => {
    console.error("Worker error:", err.message);
    if (firstInWindow("worker-error")) {
      logEvent("system_events", {
        event_type: "SERVICE_ERROR",
        severity: "ERROR",
        source_service: "worker",
        action: "RUN_WORKER",
        status: "FAILURE",
        message: err.message,
      });
    }
  });

  // <---- Worker Heartbeat START ---->
  // Created date: 20261207
  // SRS FR-8.7: each worker refreshes a short-lived Redis key so System health
  // can show which workers are alive. A worker that stops simply expires.
  const HEARTBEAT_MS = 10 * 1000;
  const workerStartedAt = new Date().toISOString();
  let tasksDone = 0;
  worker.on("completed", () => { tasksDone += 1; });
  async function beat() {
    try {
      await connection.set(
        `tracelink:worker:${WORKER_ID}`,
        JSON.stringify({ id: WORKER_ID, startedAt: workerStartedAt, lastSeen: new Date().toISOString(), tasksDone, concurrency: 5 }),
        "EX",
        Math.ceil((HEARTBEAT_MS * 3) / 1000),
      );
    } catch (error) {
      console.error("Heartbeat failed:", error.message);
    }
  }
  beat();
  setInterval(beat, HEARTBEAT_MS).unref();
  // <---- Worker Heartbeat END ---->

  console.log("Worker Service listening for jobs...");
  logEvent("system_events", {
    event_type: "SERVICE_STARTED",
    severity: "INFO",
    source_service: "worker",
    action: "START",
    status: "SUCCESS",
    message: `Worker ${WORKER_ID} listening for jobs`,
  });
}

if (require.main === module) startWorker();
module.exports = { processScanTask };

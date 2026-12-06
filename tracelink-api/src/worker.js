require("dotenv").config();
const { Worker } = require("bullmq");
const IORedis = require("ioredis");
const prisma = require("./lib/prisma");
const { analyzeHtml } = require("./lib/analyzePage");

const connection = new IORedis(process.env.REDIS_URL, {
  maxRetriesPerRequest: null,
});

const TIMEOUT_MS = 10000; // 10 seconds
const MAX_REDIRECTS = 10;
const MAX_HTML_BYTES = 2 * 1024 * 1024; // read at most 2 MB of a page

// Turns an HTTP status code into the rubric categories we care about.
function classifyStatus(status) {
  if (status >= 200 && status < 300) return "OPERATIONAL";
  if (status === 401 || status === 403) return "RESTRICTED";
  if (status === 404) return "BROKEN";
  if (status >= 400 && status < 500) return "CLIENT_ERROR";
  if (status >= 500) return "SERVER_ERROR";
  return "UNKNOWN";
}

// Only these content types are treated as retrievable webpages.
function isHtml(contentType) {
  return /text\/html|application\/xhtml\+xml/i.test(contentType || "");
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
const retryableHttpStatuses = new Set([429, 502, 503, 504]);
const retryableFailures = new Set(["TIMEOUT", "NETWORK_ERROR"]);
class TransientUrlError extends Error {}

function isRetryableOutcome(outcome) {
  return retryableHttpStatuses.has(outcome.httpStatusCode) || retryableFailures.has(outcome.failureType);
}
// <---- Transient URL Retry Policy END ---->


const worker = new Worker(
  "url-scan",
  async (job) => {
    const { jobId, urlId, url } = job.data;
    console.log(`Checking: ${url}`);

    const result = await checkUrl(url);

    // Page analysis exists only for pages that were actually retrieved.
    let pageAnalysis;
    if (result.html !== null && result.html !== undefined) {
      try {
        pageAnalysis = { create: analyzeHtml(result.html) };
      } catch (err) {
        console.error(`Page analysis failed for ${url}:`, err.message);
        pageAnalysis = { create: { analysisStatus: "FAILED" } };
      }
    }

    await prisma.scanResult.create({
      data: {
        scanJobId: jobId,
        urlId,
        technicalStatus: result.statusLabel,
        httpStatusCode: result.httpStatus,
        finalUrl: result.finalUrl,
        redirectCount: result.redirectCount,
        failureType: result.errorType,
        failureDetail: result.errorDetail,
        responseTimeMs: result.responseTimeMs,
        contentType: result.contentType,
        checkedAt: new Date(),
        ...(pageAnalysis ? { pageAnalysis } : {}),
      },
    });

    await maybeCompleteJob(jobId);
  },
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
  recordTerminalTaskFailure(job).catch(() => {
    console.error(`Could not record failure for worker task ${job?.id ?? "unknown"}`);
  });
});

console.log("Worker Service listening for jobs...");

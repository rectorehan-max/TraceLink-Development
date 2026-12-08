const { Queue } = require("bullmq");
const IORedis = require("ioredis");

// The API is a producer. Bound its wait when Redis is unavailable.
const connection = new IORedis(process.env.REDIS_URL, {
  maxRetriesPerRequest: 1,
  commandTimeout: 5000,
});
const scanQueue = new Queue("url-scan", { connection });

async function hasScanWorker() {
  // Check the same expiring heartbeat used by the system-health view.
  let cursor = "0";
  do {
    const [next, keys] = await connection.scan(cursor, "MATCH", "tracelink:worker:*", "COUNT", 100);
    if (keys.length) return true;
    cursor = next;
  } while (cursor !== "0");
  return false;
}

module.exports = { scanQueue, connection, hasScanWorker };
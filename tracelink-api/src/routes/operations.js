// Author: Amiel Chavez
// Created date: 20261122
const express = require("express");
const prisma = require("../lib/prisma");
const { requireAccount, requireInternalRole } = require("../lib/accountSession");
const { scanQueue, connection } = require("../queue/queue");

const router = express.Router();
const probeTimeoutMs = 1500;
const queueStates = ["waiting", "active", "delayed", "completed", "failed", "paused"];

// <---- Operations Health START ---->
function boundedProbe(readCounts) {
  let pending;
  return async () => {
    // Reuse slow probes so repeated requests cannot queue more dependency calls.
    pending ??= Promise.resolve().then(readCounts)
      .then((counts) => ({ status: "ok", counts }), () => ({ status: "unavailable" }))
      .finally(() => { pending = undefined; });
    let timer;
    try {
      return await Promise.race([
        pending,
        new Promise((resolve) => {
          timer = setTimeout(() => resolve({ status: "unavailable" }), probeTimeoutMs);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  };
}

const readDatabase = boundedProbe(async () => {
  const groups = await prisma.scanJob.groupBy({ by: ["scanStatus"], _count: { _all: true } });
  const counts = { QUEUED: 0, PROCESSING: 0, COMPLETED: 0, FAILED: 0 };
  for (const group of groups) counts[group.scanStatus] = group._count._all;
  return counts;
});

const readQueue = boundedProbe(async () => {
  const counts = await scanQueue.getJobCounts(...queueStates);
  return Object.fromEntries(queueStates.map((state) => [state, counts[state] ?? 0]));
});

// SRS FR-8.7 (added 20261207): live workers from their Redis heartbeats, and
// URL failures by type over the last 24 hours.
const readWorkers = boundedProbe(async () => {
  const workers = new Map();
  let cursor = "0";
  do {
    const [next, keys] = await connection.scan(cursor, "MATCH", "tracelink:worker:*", "COUNT", 100);
    const values = keys.length ? await connection.mget(keys) : [];
    for (const value of values.filter(Boolean)) {
      const worker = JSON.parse(value);
      workers.set(worker.id, worker);
    }
    cursor = next;
  } while (cursor !== "0");
  return [...workers.values()].sort((a, b) => a.id.localeCompare(b.id));
});

const readFailures = boundedProbe(async () => {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const groups = await prisma.scanResult.groupBy({
    by: ["technicalStatus"],
    where: { checkedAt: { gte: since } },
    _count: { _all: true },
  });
  const checked = groups.reduce((total, group) => total + group._count._all, 0);
  const byType = Object.fromEntries(groups
    .filter((group) => group.technicalStatus !== "OPERATIONAL")
    .map((group) => [group.technicalStatus ?? "UNKNOWN", group._count._all]));
  return { checked, byType };
});

router.get("/operations/health", requireAccount, requireInternalRole("SUPPORT", "ADMIN", "OPERATOR"), async (_req, res) => {
  const [database, queue, workers, failures] = await Promise.all([readDatabase(), readQueue(), readWorkers(), readFailures()]);
  const workerCount = workers.status === "ok" ? workers.counts.length : 0;
  const healthy = database.status === "ok" && queue.status === "ok" && workerCount > 0;
  return res.status(healthy ? 200 : 503).json({ status: healthy ? "ok" : "degraded", database, queue, workers, failures });
});
// <---- Operations Health END ---->

module.exports = router;

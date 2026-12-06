// Author: Amiel Chavez
// Created date: 20261122
const express = require("express");
const prisma = require("../lib/prisma");
const { requireAccount, requireInternalRole } = require("../lib/accountSession");
const { scanQueue } = require("../queue/queue");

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

router.get("/operations/health", requireAccount, requireInternalRole("SUPPORT", "ADMIN", "OPERATOR"), async (_req, res) => {
  const [database, queue] = await Promise.all([readDatabase(), readQueue()]);
  const healthy = database.status === "ok" && queue.status === "ok";
  return res.status(healthy ? 200 : 503).json({ status: healthy ? "ok" : "degraded", database, queue });
});
// <---- Operations Health END ---->

module.exports = router;

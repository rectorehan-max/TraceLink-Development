// Author: Rehan Recto
// Created date: 20261203
// Fresh links: which links in the current scope can be reused without a new
// check, and a way to mark them stale so the next scan checks them again.
// Personal scans are private to one person; a workspace's links are shared by
// its members. Nothing here crosses those scopes.
const express = require("express");
const prisma = require("../lib/prisma");
const { requireAccount } = require("../lib/accountSession");
const { freshnessHours } = require("../lib/scanCache");
const { logEvent } = require("../lib/logger");

const { requireSeoUser, cacheScope, workspaceAccess, workspaceAction, workspaceActionSelect, scanWrite, deny } = require("../lib/scanAuthorization");

const router = express.Router();

// <---- Cache Scope Helpers START ---->
const MAX_ID = 2147483647;
const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;
const MAX_STALE_IDS = 200;

const isId = (value) => Number.isInteger(value) && value >= 1 && value <= MAX_ID;

// Personal scope unless a workspace is named. A workspace the person does not
// belong to answers 404, the same as one that does not exist.
async function resolveScope(req, res) {
  const userId = res.locals.account.id;
  const raw = req.query.workspaceId;
  if (raw === undefined || raw === "") return { scopeKey: `u:${userId}`, workspaceId: null };

  const workspaceId = typeof raw === "string" ? Number(raw) : NaN;
  if (!isId(workspaceId)) {
    res.status(400).json({ error: "Invalid workspace ID" });
    return null;
  }
  const failure = await workspaceAccess(prisma, workspaceId, userId, "read");
  if (failure) {
    deny(res, failure);
    return null;
  }
  return { scopeKey: `w:${workspaceId}`, workspaceId };
}

// FRESH in the table only counts while the expiry time has not passed.
function stateOf(record, now) {
  if (record.cacheStatus === "STALE") return "STALE";
  return record.expiresAt > now ? "FRESH" : "EXPIRED";
}
// <---- Cache Scope Helpers END ---->

// <---- Cache Routes START ---->
// GET /api/cache?workspaceId=3&state=fresh|stale|all&q=text&limit=25&cursor=12
router.get("/cache", requireAccount, requireSeoUser, async (req, res) => {
  const scope = await resolveScope(req, res);
  if (!scope) return undefined;

  const now = new Date();
  const state = ["fresh", "stale", "all"].includes(req.query.state) ? req.query.state : "fresh";
  const where = { scopeKey: scope.scopeKey };
  if (state === "fresh") Object.assign(where, { cacheStatus: "FRESH", expiresAt: { gt: now } });
  if (state === "stale") where.OR = [{ cacheStatus: "STALE" }, { expiresAt: { lte: now } }];

  const search = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 200) : "";
  if (search) where.normalizedUrl = { contains: search, mode: "insensitive" };

  const requested = Number.parseInt(typeof req.query.limit === "string" ? req.query.limit : "", 10);
  const limit = Number.isInteger(requested) ? Math.min(Math.max(requested, 1), MAX_LIMIT) : DEFAULT_LIMIT;
  const cursor = typeof req.query.cursor === "string" ? Number(req.query.cursor) : null;
  if (cursor !== null && !isId(cursor)) return res.status(400).json({ error: "Invalid cursor" });
  if (cursor && !await prisma.cacheRecord.findFirst({
    where: { id: cursor, scopeKey: scope.scopeKey }, select: { id: true },
  })) {
    return res.status(404).json({ error: "Cache cursor not found" });
  }

  const [rows, fresh, total] = await Promise.all([
    prisma.cacheRecord.findMany({
      where,
      orderBy: [{ checkedAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        normalizedUrl: true,
        cacheStatus: true,
        checkedAt: true,
        expiresAt: true,
        staleReason: true,
        markedStaleAt: true,
        scanResultId: true,
        scanResult: {
          select: {
            scanJobId: true,
            technicalStatus: true,
            httpStatusCode: true,
            pageAnalysis: {
              select: {
                title: true,
                aiEvaluation: {
                  select: {
                    targetKeyword: true,
                    evaluationStatus: true,
                    relevance: true,
                    quality: true,
                    keywordAlignment: true,
                    spamSignals: true,
                    explanation: true,
                    recommendation: true,
                  },
                },
              },
            },
          },
        },
      },
    }),
    prisma.cacheRecord.count({ where: { scopeKey: scope.scopeKey, cacheStatus: "FRESH", expiresAt: { gt: now } } }),
    prisma.cacheRecord.count({ where: { scopeKey: scope.scopeKey } }),
  ]);

  const page = rows.slice(0, limit);
  return res.json({
    records: page.map((record) => ({
      id: record.id,
      url: record.normalizedUrl,
      state: stateOf(record, now),
      checkedAt: record.checkedAt,
      expiresAt: record.expiresAt,
      staleReason: record.staleReason,
      markedStaleAt: record.markedStaleAt,
      jobId: record.scanResult.scanJobId,
      resultId: record.scanResultId,
      technicalStatus: record.scanResult.technicalStatus,
      httpStatus: record.scanResult.httpStatusCode,
      pageTitle: record.scanResult.pageAnalysis?.title ?? null,
      evaluation: record.scanResult.pageAnalysis?.aiEvaluation ?? null,
    })),
    nextCursor: rows.length > limit ? page[page.length - 1].id : null,
    counts: { fresh, stale: total - fresh },
    freshnessHours: freshnessHours(),
  });
});

// POST /api/cache/stale  { "recordIds": [1, 2, 3] }
// Marks fresh links stale. The next scan that includes them checks the page,
// its structure and the AI evaluation again.
router.post("/cache/stale", requireAccount, requireSeoUser, async (req, res) => {
  const ids = req.body?.recordIds;
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > MAX_STALE_IDS || !ids.every(isId)) {
    return res.status(400).json({ error: `Send between 1 and ${MAX_STALE_IDS} link IDs` });
  }

  const result = await scanWrite(req, res, async (tx, userId) => {
    const allowed = { id: { in: [...new Set(ids)] }, cacheStatus: "FRESH", ...cacheScope(userId) };
    const targets = await tx.cacheRecord.findMany({
      where: allowed,
      select: { id: true, workspaceId: true, workspace: workspaceActionSelect(userId) },
    });
    if (!targets.length) return { status: 404, error: "No matching fresh links" };
    for (const target of targets) {
      const failure = workspaceAction(target.workspace, target.workspace?.members[0]?.role, "refresh");
      if (failure) return failure;
    }

    const { count } = await tx.cacheRecord.updateMany({
      where: { id: { in: targets.map((target) => target.id) }, cacheStatus: "FRESH" },
      data: { cacheStatus: "STALE", staleReason: "MARKED_BY_USER", markedStaleById: userId, markedStaleAt: new Date() },
    });
    return { count, workspaceIds: [...new Set(targets.map((target) => target.workspaceId))] };
  });
  if (result.error) return deny(res, result);
  const { count, workspaceIds } = result;
  const userId = res.locals.account.id;
  logEvent("system_events", {
    event_type: "CACHE_MARKED_STALE",
    severity: "INFO",
    source_service: "api",
    action: "MARK_STALE",
    status: "SUCCESS",
    correlation_id: res.locals.correlationId,
    actor_user_id: userId,
    workspace_id: workspaceIds.length === 1 ? workspaceIds[0] : undefined,
    message: `${count} link${count === 1 ? "" : "s"} marked stale`,
    metadata: { record_count: count },
  });
  return res.json({ updated: count });
});
// <---- Cache Routes END ---->

module.exports = router;

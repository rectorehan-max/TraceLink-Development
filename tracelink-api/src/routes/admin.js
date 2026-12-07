// Created date: 20261207
// System Administrator tools from SRS v0.3:
//   FR-8.4 view platform user accounts and manage access control
//   FR-8.6 run stored-data integrity checks, preserving the evidence
// Every route needs the ADMIN internal role (FR-8.1); a refusal is logged by
// requireInternalRole (FR-8.8).
const express = require("express");
const prisma = require("../lib/prisma");
const { requireAccount, requireInternalRole } = require("../lib/accountSession");
const { logEvent, logSecurity } = require("../lib/logger");

const router = express.Router();
const requireAdmin = requireInternalRole("ADMIN");

const ROLES = ["USER", "SUPPORT", "ADMIN", "OPERATOR"];
// DELETED is final and only reached through the owner's own deletion (FR-1.7).
const STATUSES = ["ACTIVE", "ARCHIVED", "SUSPENDED"];
const MAX_ID = 2147483647;
const isId = (value) => Number.isInteger(value) && value >= 1 && value <= MAX_ID;

// <---- Platform User Accounts START ---->
// GET /api/admin/users?q=text&role=ADMIN&status=ACTIVE&limit=25&cursor=12
router.get("/admin/users", requireAccount, requireAdmin, async (req, res) => {
  const where = {};
  const search = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 150) : "";
  if (search) {
    const asId = /^[1-9][0-9]*$/.test(search) && Number(search) <= MAX_ID ? Number(search) : null;
    where.OR = [
      { fullName: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
      ...(asId ? [{ id: asId }] : []),
    ];
  }
  if (ROLES.includes(req.query.role)) where.internalRole = req.query.role;
  if ([...STATUSES, "DELETED"].includes(req.query.status)) where.accountStatus = req.query.status;

  const requested = Number.parseInt(typeof req.query.limit === "string" ? req.query.limit : "", 10);
  const limit = Number.isInteger(requested) ? Math.min(Math.max(requested, 1), 100) : 25;
  const cursor = typeof req.query.cursor === "string" ? Number(req.query.cursor) : null;
  if (cursor !== null && !isId(cursor)) return res.status(400).json({ error: "Invalid cursor" });

  const [rows, counts] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { id: "asc" },
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true, fullName: true, email: true, internalRole: true, accountStatus: true,
        createdAt: true, statusChangedAt: true,
        _count: { select: { workspaceMemberships: true, sessions: true } },
      },
    }),
    prisma.user.groupBy({ by: ["accountStatus"], _count: { _all: true } }),
  ]);
  const page = rows.slice(0, limit);
  return res.json({
    users: page.map(({ _count, ...user }) => ({ ...user, workspaces: _count.workspaceMemberships, activeSessions: _count.sessions })),
    nextCursor: rows.length > limit ? page.at(-1).id : null,
    counts: Object.fromEntries(counts.map((group) => [group.accountStatus, group._count._all])),
  });
});

// PATCH /api/admin/users/:userId  { "internalRole": "SUPPORT" } and/or { "accountStatus": "SUSPENDED" }
router.patch("/admin/users/:userId", requireAccount, requireAdmin, async (req, res) => {
  const userId = /^[1-9][0-9]*$/.test(req.params.userId) ? Number(req.params.userId) : NaN;
  if (!isId(userId)) return res.status(400).json({ error: "Invalid account ID" });
  const { internalRole, accountStatus } = req.body ?? {};
  if (internalRole === undefined && accountStatus === undefined) return res.status(400).json({ error: "Nothing to change" });
  if (internalRole !== undefined && !ROLES.includes(internalRole)) return res.status(400).json({ error: "Unknown internal role" });
  if (accountStatus !== undefined && !STATUSES.includes(accountStatus)) {
    return res.status(400).json({ error: "Use a status of ACTIVE, ARCHIVED or SUSPENDED" });
  }
  // Prevents an administrator from locking themselves (and possibly everyone) out.
  if (userId === res.locals.account.id) {
    return res.status(409).json({ error: "You can't change your own role or status. Ask another administrator." });
  }

  const target = await prisma.user.findUnique({ where: { id: userId }, select: { internalRole: true, accountStatus: true } });
  if (!target) return res.status(404).json({ error: "Account not found" });
  if (target.accountStatus === "DELETED") return res.status(409).json({ error: "Deleted accounts can't be changed" });

  // Keep at least one active administrator.
  const losesAdmin = target.internalRole === "ADMIN" && target.accountStatus === "ACTIVE" &&
    ((internalRole && internalRole !== "ADMIN") || (accountStatus && accountStatus !== "ACTIVE"));
  if (losesAdmin) {
    const activeAdmins = await prisma.user.count({ where: { internalRole: "ADMIN", accountStatus: "ACTIVE" } });
    if (activeAdmins <= 1) return res.status(409).json({ error: "TraceLink needs at least one active administrator" });
  }

  const data = {};
  if (internalRole !== undefined) data.internalRole = internalRole;
  if (accountStatus !== undefined && accountStatus !== target.accountStatus) {
    data.accountStatus = accountStatus;
    data.statusChangedAt = new Date();
  }
  const signOut = data.accountStatus && data.accountStatus !== "ACTIVE";
  const user = await prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: userId },
      data,
      select: { id: true, fullName: true, email: true, internalRole: true, accountStatus: true, createdAt: true, statusChangedAt: true },
    });
    // A role change takes effect on the next request; a deactivated account is signed out now.
    if (signOut) await tx.accountSession.deleteMany({ where: { userId } });
    return updated;
  });

  if (internalRole !== undefined && internalRole !== target.internalRole) {
    logSecurity(req, res, {
      event_type: "INTERNAL_ROLE_CHANGED",
      action: "CHANGE_INTERNAL_ROLE",
      metadata: { target_user_id: userId, from: target.internalRole, to: internalRole },
    });
  }
  if (data.accountStatus) {
    logSecurity(req, res, {
      event_type: "ACCOUNT_STATUS_CHANGED",
      action: "CHANGE_ACCOUNT_STATUS",
      metadata: { target_user_id: userId, from: target.accountStatus, to: data.accountStatus, sessions_ended: Boolean(signOut) },
    });
  }
  return res.json({ user });
});
// <---- Platform User Accounts END ---->

// <---- Stored Data Integrity START ---->
// Each check is a read-only query that returns the IDs that break a rule the
// rest of the system relies on. Nothing is changed or deleted, so the evidence
// stays in place for follow-up. Results are recorded in system_events.
const SAMPLE = 20;
const CHECKS = [
  {
    id: "batch_counts",
    label: "Batch row counts add up",
    explain: "Valid, invalid and duplicate counts must add up to the rows in the file and match the stored URL rows.",
    sql: `SELECT b.url_batch_id AS id FROM url_batch b
          WHERE b.valid_count + b.invalid_count + b.duplicate_count <> b.total_rows
             OR b.total_rows <> (SELECT COUNT(*) FROM url u WHERE u.url_batch_id = b.url_batch_id)
             OR b.valid_count <> (SELECT COUNT(*) FROM url u WHERE u.url_batch_id = b.url_batch_id AND u.input_status = 'VALID')`,
  },
  {
    id: "job_counts",
    label: "Finished scan counts match results",
    explain: "A completed scan's processed count must equal its total and the number of checked results.",
    sql: `SELECT j.scan_job_id AS id FROM scan_job j
          WHERE j.scan_status = 'COMPLETED'
            AND (j.processed_count <> j.total_urls
              OR j.processed_count <> (SELECT COUNT(*) FROM scan_result r WHERE r.scan_job_id = j.scan_job_id AND r.checked_at IS NOT NULL)
              OR j.success_count + j.failed_count <> j.processed_count)`,
  },
  {
    id: "cache_operational",
    label: "Fresh links only reuse working results",
    explain: "A cache record must point at a working (OPERATIONAL) result; failures are never reused (FR-6.5).",
    sql: `SELECT c.cache_record_id AS id FROM cache_record c
          JOIN scan_result r ON r.scan_result_id = c.scan_result_id
          WHERE COALESCE(r.technical_status, '') <> 'OPERATIONAL'`,
  },
  {
    id: "workspace_owner",
    label: "Every workspace has exactly one owner",
    explain: "Membership and ownership transfer rely on a single OWNER per workspace.",
    sql: `SELECT w.workspace_id AS id FROM workspace w
          WHERE (SELECT COUNT(*) FROM workspace_member m WHERE m.workspace_id = w.workspace_id AND m.role = 'OWNER') <> 1`,
  },
  {
    id: "override_status",
    label: "Overrides name a status",
    explain: "An OVERRIDDEN manual review must record the status it chose (FR-7.3).",
    sql: `SELECT manual_review_id AS id FROM manual_review WHERE decision = 'OVERRIDDEN' AND override_status IS NULL`,
  },
  {
    id: "inactive_sessions",
    label: "No sessions for inactive accounts",
    explain: "Archived, suspended and deleted accounts must not keep sign-in sessions.",
    sql: `SELECT s.account_session_id AS id FROM account_session s
          JOIN "user" u ON u.user_id = s.user_id
          WHERE u.account_status <> 'ACTIVE'`,
  },
  {
    id: "stuck_jobs",
    label: "No scans stuck for over an hour",
    explain: "A queued or processing scan with no update for an hour may need a retry or worker check.",
    sql: `SELECT scan_job_id AS id FROM scan_job
          WHERE scan_status IN ('QUEUED', 'PROCESSING') AND updated_at < NOW() - INTERVAL '1 hour'`,
  },
];

router.get("/admin/integrity", requireAccount, requireAdmin, async (req, res) => {
  const startedAt = Date.now();
  const results = [];
  for (const check of CHECKS) {
    try {
      const rows = await prisma.$queryRawUnsafe(`${check.sql} ORDER BY 1 LIMIT ${SAMPLE + 1}`);
      const ids = rows.map((row) => Number(row.id));
      results.push({
        id: check.id,
        label: check.label,
        explain: check.explain,
        status: ids.length ? "FAIL" : "PASS",
        sampleIds: ids.slice(0, SAMPLE),
        more: ids.length > SAMPLE,
      });
    } catch (error) {
      results.push({ id: check.id, label: check.label, explain: check.explain, status: "ERROR", sampleIds: [], error: error.message });
    }
  }
  const failed = results.filter((result) => result.status !== "PASS");
  logEvent("system_events", {
    event_type: failed.length ? "INTEGRITY_CHECK_FAILED" : "INTEGRITY_CHECK_PASSED",
    severity: failed.length ? "WARNING" : "INFO",
    source_service: "api",
    action: "RUN_INTEGRITY_CHECK",
    status: failed.length ? "FAILURE" : "SUCCESS",
    actor_user_id: res.locals.account.id,
    correlation_id: res.locals.correlationId,
    message: `${results.length - failed.length} of ${results.length} integrity checks passed`,
    metadata: { failed: failed.map((result) => ({ id: result.id, sample_ids: result.sampleIds })) },
  });
  return res.json({ checkedAt: new Date(), durationMs: Date.now() - startedAt, results });
});
// <---- Stored Data Integrity END ---->

module.exports = router;

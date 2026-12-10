// Author: Amiel Chavez
// Created date: 20261122
const express = require("express");
const prisma = require("../lib/prisma");
const { requireAccount, requireInternalRole, requireSupport } = require("../lib/accountSession");
const { logSecurity } = require("../lib/logger");

const { lifecycleTransaction, currentActor } = require("../lib/accountLifecycle");

const router = express.Router();

function boundedText(value, max) {
  const text = typeof value === "string" ? value.trim() : "";
  return text && text.length <= max && !text.includes("\0") ? text : null;
}

// SRS FR-8.2 ticket categories (added 20261207). The SRS names the fields but not
// their values; these are the team's to adjust.
const ISSUE_TYPES = ["SCAN_PROBLEM", "RESULTS_REPORTS", "ACCOUNT_ACCESS", "WORKSPACE", "DATA_PRIVACY", "OTHER"];
const TECHNICAL_INCIDENT_TYPES = ["TECHNICAL_INCIDENT", "SCAN_PROBLEM", "RESULTS_REPORTS"];
const DIRECT_FIELDS = ["subject", "description", "issueType", "severity", "workspaceId", "note"];
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];

function positiveId(value) {
  return typeof value === "string" && /^[1-9][0-9]*$/.test(value) && Number(value) <= 2147483647
    ? Number(value)
    : null;
}

// <---- Personal Support Tickets START ---->
router.post("/support/tickets", requireAccount, (req, res) => submitTicket(req, res));
router.post("/support/tickets/direct-escalation", requireAccount, requireInternalRole("OPERATOR"),
  (req, res) => submitTicket(req, res, true));

async function submitTicket(req, res, direct = false) {
  const subject = boundedText(req.body?.subject, 150);
  const description = boundedText(req.body?.description, 4000);
  if (!subject || !description) {
    return sendTicket(res, { status: 400, code: "INVALID_TICKET",
      error: "Provide a subject and a description within 150 and 4000 characters" });
  }
  // SRS FR-8.2 (added 20261207): issue type, severity and an optional workspace.
  const { issueType = "OTHER", severity = "MEDIUM", workspaceId = null } = req.body ?? {};
  const allowedTypes = direct ? TECHNICAL_INCIDENT_TYPES : ISSUE_TYPES;
  if (!allowedTypes.includes(issueType) || !SEVERITIES.includes(severity)) {
    return sendTicket(res, { status: 400, code: "INVALID_TICKET_CATEGORY",
      error: direct ? "Choose a technical incident type and a valid severity" : "Choose a valid issue type and severity" });
  }
  const note = direct ? boundedText(req.body?.note, 2000) : null;
  const directRequestKey = direct ? req.get("Idempotency-Key")?.toLowerCase() : null;
  if (direct && (!note || !directRequestKey || !UUID_V4.test(directRequestKey)
    || Object.keys(req.body).some((field) => !DIRECT_FIELDS.includes(field)))) {
    return sendTicket(res, { status: 400, code: "INVALID_DIRECT_ESCALATION",
      error: "Provide a justification of up to 2000 characters and a UUID v4 Idempotency-Key. Use only incident fields." });
  }
  const result = await lifecycleTransaction(async (tx) => {
    const actor = await currentActor(tx, req, res);
    if (!actor) return { status: 401, error: "Sign-in required" };
    if (direct && actor.internalRole !== "OPERATOR") {
      return { status: 403, code: "OPERATOR_REQUIRED", error: "Active Platform Operator access required" };
    }
    if (direct) {
      const previous = await tx.supportTicket.findUnique({
        where: { requesterId_directRequestKey: { requesterId: actor.id, directRequestKey } },
      });
      if (previous) {
        const sameIncident = previous.subject === subject && previous.description === description
          && previous.issueType === issueType && previous.severity === severity
          && previous.workspaceId === workspaceId && previous.escalationNote === note;
        if (sameIncident) return { ticket: previous, replay: true };
        return { status: 409, code: "IDEMPOTENCY_CONFLICT", error: "This key already identifies another submission" };
      }
    }
    if (workspaceId !== null) {
      const member = Number.isInteger(workspaceId) && workspaceId > 0 && workspaceId <= 2147483647
        ? await tx.workspaceMember.findUnique({
          where: { workspaceId_userId: { workspaceId, userId: actor.id } },
          select: { userId: true },
        })
        : null;
      if (!member) return { status: 400, code: "INVALID_TICKET_WORKSPACE", error: "Choose one of your own workspaces, or none" };
    }
    const ticket = await tx.supportTicket.create({
      data: {
        requesterId: actor.id, subject, description, issueType, severity, workspaceId,
        ...(direct && {
          directRequestKey, escalatedToRole: "ADMIN", escalationNote: note,
          escalatedById: actor.id, escalatedAt: new Date(),
        }),
      },
    });
    return { ticket };
  });
  if (direct && !result.error && !result.replay) {
    logSecurity(req, res, {
      event_type: "TICKET_ESCALATED", action: "OPERATOR_DIRECT_ESCALATION",
      metadata: { ticket_id: result.ticket.id, to_role: "ADMIN" },
    });
  }
  return sendTicket(res, result, result.replay ? 200 : 201);
}

router.get("/support/tickets/:ticketId", requireAccount, async (req, res) => {
  const id = positiveId(req.params.ticketId);
  if (!id) return res.status(400).json({ error: "Invalid ticket ID" });
  const ticket = await prisma.supportTicket.findFirst({
    where: { id, requesterId: res.locals.account.id },
  });
  if (!ticket) return res.status(404).json({ error: "Ticket not found" });
  return sendTicket(res, { ticket });
});
// <---- Personal Support Tickets END ---->

// <---- Internal Support Queue START ---->
async function listTickets(req, res, where) {
  const { beforeId, limit = "20" } = req.query;
  const take = positiveId(limit);
  const before = beforeId === undefined ? undefined : positiveId(beforeId);
  if (!take || take > 100 || before === null) {
    return res.status(400).json({ error: "Use a valid beforeId and a limit from 1 to 100" });
  }
  const tickets = await prisma.supportTicket.findMany({
    where: { ...where, ...(before === undefined ? {} : { id: { lt: before } }) },
    orderBy: { id: "desc" },
    take: take + 1,
    include: { workspace: { select: { id: true, name: true } } },
  });
  const page = tickets.slice(0, take);
  return res.json({ tickets: page.map(publicTicket), nextBeforeId: tickets.length > take ? page.at(-1).id : null });
}

router.get("/support/tickets", requireAccount, (req, res) =>
  listTickets(req, res, { requesterId: res.locals.account.id }));

router.get("/support/queue", requireAccount, requireSupport, (req, res) =>
  listTickets(req, res, { escalatedToRole: null }));

function publicTicket({ directRequestKey, ...ticket }) {
  return ticket;
}

function sendTicket(res, result, successStatus = 200) {
  if (result.error) {
    return res.status(result.status).json({
      error: result.error, code: result.code, correlationId: res.locals.correlationId,
    });
  }
  return res.status(successStatus).json({ ticket: publicTicket(result.ticket) });
}

function changeTicket(req, res, id, requiredRole, update) {
  const resolvingEscalation = requiredRole === "ADMIN";
  return lifecycleTransaction(async (tx) => {
    const actor = await currentActor(tx, req, res);
    if (!actor) return { status: 401, error: "Sign-in required" };
    if (actor.internalRole !== requiredRole) return { status: 403, error: "Internal role access required" };
    await tx.$queryRaw`SELECT support_ticket_id FROM support_ticket WHERE support_ticket_id = ${id} FOR UPDATE`;
    const ticket = await tx.supportTicket.findUnique({ where: { id } });
    if (!ticket || (resolvingEscalation && ticket.escalatedToRole !== "ADMIN")
      || (!resolvingEscalation && ticket.directRequestKey !== null)) {
      return { status: 404, error: "Ticket not found" };
    }
    if (ticket.status === "RESOLVED") {
      return { status: 409, code: "TICKET_RESOLVED", error: "Ticket is already resolved" };
    }
    if (!resolvingEscalation && ticket.escalatedToRole) {
      return { status: 409, code: "TICKET_ESCALATED", error: "Ticket is already escalated" };
    }
    const data = await update(tx, actor, ticket);
    if (data.error) return data;
    return { ticket: await tx.supportTicket.update({ where: { id }, data }) };
  });
}

router.patch("/support/queue/:ticketId/assignment", requireAccount, requireSupport, async (req, res) => {
  const id = positiveId(req.params.ticketId);
  const { assigneeId } = req.body ?? {};
  if (!id || !Number.isInteger(assigneeId) || assigneeId < 1 || assigneeId > 2147483647) {
    return res.status(400).json({ error: "Provide valid ticket and assignee IDs" });
  }
  const result = await changeTicket(req, res, id, "SUPPORT", async (tx) => {
    const assignee = await tx.user.findFirst({
      where: { id: assigneeId, internalRole: "SUPPORT", accountStatus: "ACTIVE" },
      select: { id: true },
    });
    if (!assignee) return { status: 404, error: "Active support assignee not found" };
    return { assigneeId, status: "ASSIGNED" };
  });
  return sendTicket(res, result);
});

router.patch("/support/queue/:ticketId/resolution", requireAccount, requireSupport, async (req, res) => {
  const id = positiveId(req.params.ticketId);
  const resolution = boundedText(req.body?.resolution, 4000);
  if (!id || !resolution) return res.status(400).json({ error: "Provide a valid ticket ID and resolution" });
  const result = await changeTicket(req, res, id, "SUPPORT", () =>
    ({ resolution, status: "RESOLVED", resolvedAt: new Date() }));
  return sendTicket(res, result);
});
// <---- Internal Support Queue END ---->

// <---- Ticket Escalation START ---->
router.patch("/support/queue/:ticketId/escalation", requireAccount, requireSupport, async (req, res) => {
  const id = positiveId(req.params.ticketId);
  const { toRole } = req.body ?? {};
  const note = boundedText(req.body?.note, 2000);
  if (!id || toRole !== "ADMIN" || !note) {
    return sendTicket(res, { status: 400, code: "INVALID_SUPPORT_ESCALATION",
      error: "Choose System Administrators and describe the evidence (up to 2000 characters)" });
  }
  const result = await changeTicket(req, res, id, "SUPPORT", (_tx, actor) =>
    ({ escalatedToRole: toRole, escalationNote: note, escalatedById: actor.id, escalatedAt: new Date() }));
  if (result.error) return sendTicket(res, result);
  logSecurity(req, res, {
    event_type: "TICKET_ESCALATED",
    action: "ESCALATE_TICKET",
    metadata: { ticket_id: id, to_role: toRole },
  });
  return sendTicket(res, result);
});

router.get("/support/escalations", requireAccount, requireInternalRole("ADMIN"), (req, res) =>
  listTickets(req, res, { escalatedToRole: "ADMIN" }));

router.patch("/support/escalations/:ticketId/resolution", requireAccount, requireInternalRole("ADMIN"), async (req, res) => {
  const id = positiveId(req.params.ticketId);
  const resolution = boundedText(req.body?.resolution, 4000);
  if (!id || !resolution) return res.status(400).json({ error: "Provide a valid ticket ID and resolution" });
  const result = await changeTicket(req, res, id, "ADMIN", () =>
    ({ resolution, status: "RESOLVED", resolvedAt: new Date() }));
  if (!result.error) {
    logSecurity(req, res, { event_type: "ESCALATION_RESOLVED", action: "RESOLVE_ESCALATION", metadata: { ticket_id: id } });
  }
  return sendTicket(res, result);
});
// <---- Ticket Escalation END ---->

module.exports = router;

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
const SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];

function positiveId(value) {
  return typeof value === "string" && /^[1-9][0-9]*$/.test(value) && Number(value) <= 2147483647
    ? Number(value)
    : null;
}

// <---- Personal Support Tickets START ---->
router.post("/support/tickets", requireAccount, async (req, res) => {
  const subject = boundedText(req.body?.subject, 150);
  const description = boundedText(req.body?.description, 4000);
  if (!subject || !description) {
    return res.status(400).json({ error: "Provide a subject and a description within 150 and 4000 characters" });
  }
  // SRS FR-8.2 (added 20261207): issue type, severity and an optional workspace.
  const { issueType = "OTHER", severity = "MEDIUM", workspaceId = null } = req.body ?? {};
  if (!ISSUE_TYPES.includes(issueType) || !SEVERITIES.includes(severity)) {
    return res.status(400).json({ error: "Choose a valid issue type and severity" });
  }
  const result = await lifecycleTransaction(async (tx) => {
    const actor = await currentActor(tx, req, res);
    if (!actor) return { status: 401, error: "Sign-in required" };
    if (workspaceId !== null) {
      const member = Number.isInteger(workspaceId) && workspaceId > 0 && workspaceId <= 2147483647
        ? await tx.workspaceMember.findUnique({
          where: { workspaceId_userId: { workspaceId, userId: actor.id } },
          select: { userId: true },
        })
        : null;
      if (!member) return { status: 400, error: "Choose one of your own workspaces, or none" };
    }
    const ticket = await tx.supportTicket.create({
      data: { requesterId: actor.id, subject, description, issueType, severity, workspaceId },
    });
    return { ticket };
  });
  return sendTicket(res, result, 201);
});

router.get("/support/tickets/:ticketId", requireAccount, async (req, res) => {
  const id = positiveId(req.params.ticketId);
  if (!id) return res.status(400).json({ error: "Invalid ticket ID" });
  const ticket = await prisma.supportTicket.findFirst({
    where: { id, requesterId: res.locals.account.id },
  });
  if (!ticket) return res.status(404).json({ error: "Ticket not found" });
  return res.json({ ticket });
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
  return res.json({ tickets: page, nextBeforeId: tickets.length > take ? page.at(-1).id : null });
}

router.get("/support/tickets", requireAccount, (req, res) =>
  listTickets(req, res, { requesterId: res.locals.account.id }));

router.get("/support/queue", requireAccount, requireSupport, (req, res) =>
  listTickets(req, res, {}));

function sendTicket(res, result, successStatus = 200) {
  if (result.error) return res.status(result.status).json({ error: result.error, code: result.code });
  return res.status(successStatus).json({ ticket: result.ticket });
}

function changeTicket(req, res, id, roles, update, receiving = false) {
  return lifecycleTransaction(async (tx) => {
    const actor = await currentActor(tx, req, res);
    if (!actor) return { status: 401, error: "Sign-in required" };
    if (!roles.includes(actor.internalRole)) return { status: 403, error: "Active support access required" };
    await tx.$queryRaw`SELECT support_ticket_id FROM support_ticket WHERE support_ticket_id = ${id} FOR UPDATE`;
    const ticket = await tx.supportTicket.findUnique({ where: { id } });
    if (!ticket || (receiving && actor.internalRole !== ticket.escalatedToRole)) {
      return { status: 404, error: "Ticket not found" };
    }
    if (ticket.status === "RESOLVED") {
      return { status: 409, code: "TICKET_RESOLVED", error: "Ticket is already resolved" };
    }
    if (!receiving && ticket.escalatedToRole) {
      return { status: 409, code: "TICKET_ESCALATED", error: `Ticket was escalated to ${roleLabel(ticket.escalatedToRole)}` };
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
  const result = await changeTicket(req, res, id, ["SUPPORT"], async (tx) => {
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
  const result = await changeTicket(req, res, id, ["SUPPORT"], () =>
    ({ resolution, status: "RESOLVED", resolvedAt: new Date() }));
  return sendTicket(res, result);
});
// <---- Internal Support Queue END ---->

// <---- Ticket Escalation START ---->
// Created date: 20261207
// SRS FR-8.2, FR-8.8, UC-07 step 4: support staff hand a verified incident to
// another internal role with evidence. The receiving role acts on it; the
// escalation gives the support account no extra permission.
const escalationRoles = ["ADMIN", "OPERATOR"];
function roleLabel(role) {
  return { ADMIN: "System Administrators", OPERATOR: "Platform Operators" }[role] ?? role;
}

router.patch("/support/queue/:ticketId/escalation", requireAccount, requireSupport, async (req, res) => {
  const id = positiveId(req.params.ticketId);
  const { toRole } = req.body ?? {};
  const note = boundedText(req.body?.note, 2000);
  if (!id || !escalationRoles.includes(toRole) || !note) {
    return res.status(400).json({ error: "Choose System Administrators or Platform Operators and describe the evidence (up to 2000 characters)" });
  }
  const result = await changeTicket(req, res, id, ["SUPPORT"], (_tx, actor) =>
    ({ escalatedToRole: toRole, escalationNote: note, escalatedById: actor.id, escalatedAt: new Date() }));
  if (result.error) return sendTicket(res, result);
  logSecurity(req, res, {
    event_type: "TICKET_ESCALATED",
    action: "ESCALATE_TICKET",
    metadata: { ticket_id: id, to_role: toRole },
  });
  return sendTicket(res, result);
});

// The receiving role's queue: tickets escalated to the caller's own role only.
router.get("/support/escalations", requireAccount, requireInternalRole(...escalationRoles), (req, res) =>
  listTickets(req, res, { escalatedToRole: res.locals.account.internalRole }));

router.patch("/support/escalations/:ticketId/escalation", requireAccount, requireInternalRole("OPERATOR"), async (req, res) => {
  const id = positiveId(req.params.ticketId);
  const note = boundedText(req.body?.note, 2000);
  if (!id || !note || req.body?.toRole !== "ADMIN") {
    return res.status(400).json({ code: "INVALID_OPERATOR_HANDOFF",
      error: "Choose System Administrators and provide a handoff note of up to 2000 characters." });
  }
  const result = await changeTicket(req, res, id, ["OPERATOR"], (_tx, actor, ticket) => {
    if (ticket.requesterId === actor.id) {
      return { status: 403, code: "TICKET_SELF_ESCALATION_FORBIDDEN", error: "Another operator must handle your ticket." };
    }
    return { escalatedToRole: "ADMIN", operatorHandoffNote: note, operatorHandoffById: actor.id,
      operatorHandoffAt: new Date() };
  }, true);
  if (!result.error) {
    logSecurity(req, res, {
      event_type: "TICKET_ESCALATED", action: "OPERATOR_HANDOFF",
      metadata: { ticket_id: id, from_role: "OPERATOR", to_role: "ADMIN" },
    });
  }
  return sendTicket(res, result);
});

router.patch("/support/escalations/:ticketId/resolution", requireAccount, requireInternalRole(...escalationRoles), async (req, res) => {
  const id = positiveId(req.params.ticketId);
  const resolution = boundedText(req.body?.resolution, 4000);
  if (!id || !resolution) return res.status(400).json({ error: "Provide a valid ticket ID and resolution" });
  const result = await changeTicket(req, res, id, escalationRoles, () =>
    ({ resolution, status: "RESOLVED", resolvedAt: new Date() }), true);
  if (!result.error) {
    logSecurity(req, res, { event_type: "ESCALATION_RESOLVED", action: "RESOLVE_ESCALATION", metadata: { ticket_id: id } });
  }
  return sendTicket(res, result);
});
// <---- Ticket Escalation END ---->

module.exports = router;

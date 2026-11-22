// Author: Amiel Chavez
// Created date: 20261122
const express = require("express");
const prisma = require("../lib/prisma");
const { requireAccount } = require("../lib/accountSession");

const router = express.Router();

function boundedText(value, max) {
  const text = typeof value === "string" ? value.trim() : "";
  return text && text.length <= max && !text.includes("\0") ? text : null;
}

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
  const ticket = await prisma.supportTicket.create({
    data: { requesterId: res.locals.account.id, subject, description },
  });
  return res.status(201).json({ ticket });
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
async function requireSupport(_req, res, next) {
  const support = await prisma.user.findFirst({
    where: { id: res.locals.account.id, internalRole: "SUPPORT", accountStatus: "ACTIVE" },
    select: { id: true },
  });
  if (!support) return res.status(403).json({ error: "Internal support access required" });
  return next();
}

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
  });
  const page = tickets.slice(0, take);
  return res.json({ tickets: page, nextBeforeId: tickets.length > take ? page.at(-1).id : null });
}

router.get("/support/tickets", requireAccount, (req, res) =>
  listTickets(req, res, { requesterId: res.locals.account.id }));

router.get("/support/queue", requireAccount, requireSupport, (req, res) =>
  listTickets(req, res, {}));

async function updateUnresolvedTicket(id, data, res) {
  try {
    const ticket = await prisma.supportTicket.update({
      where: { id, status: { not: "RESOLVED" } },
      data,
    });
    return res.json({ ticket });
  } catch (error) {
    if (error.code !== "P2025") throw error;
  }

  const exists = await prisma.supportTicket.findUnique({ where: { id }, select: { id: true } });
  if (!exists) return res.status(404).json({ error: "Ticket not found" });
  return res.status(409).json({ error: "Ticket is already resolved" });
}

router.patch("/support/queue/:ticketId/assignment", requireAccount, requireSupport, async (req, res) => {
  const id = positiveId(req.params.ticketId);
  const { assigneeId } = req.body ?? {};
  if (!id || !Number.isInteger(assigneeId) || assigneeId < 1 || assigneeId > 2147483647) {
    return res.status(400).json({ error: "Provide valid ticket and assignee IDs" });
  }
  const assignee = await prisma.user.findFirst({
    where: { id: assigneeId, internalRole: "SUPPORT", accountStatus: "ACTIVE" },
    select: { id: true },
  });
  if (!assignee) return res.status(404).json({ error: "Active support assignee not found" });
  return updateUnresolvedTicket(id, { assigneeId, status: "ASSIGNED" }, res);
});

router.patch("/support/queue/:ticketId/resolution", requireAccount, requireSupport, async (req, res) => {
  const id = positiveId(req.params.ticketId);
  const resolution = boundedText(req.body?.resolution, 4000);
  if (!id || !resolution) return res.status(400).json({ error: "Provide a valid ticket ID and resolution" });
  return updateUnresolvedTicket(id, { resolution, status: "RESOLVED", resolvedAt: new Date() }, res);
});
// <---- Internal Support Queue END ---->

module.exports = router;

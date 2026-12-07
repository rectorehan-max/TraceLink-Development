const crypto = require("crypto");
const express = require("express");
const multer = require("multer");
const prisma = require("../lib/prisma");
const { parseUrlFile } = require("../lib/parseUrlFile");
const { normalizeUrl } = require("../lib/normalizeUrl");
const { requireAccount } = require("../lib/accountSession");

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
});

// POST /api/batches
// Accepts a CSV or XLSX upload, normalizes every row, flags
// invalid and duplicate rows, and stores a URL_BATCH. Does NOT start scanning.
router.post("/batches", requireAccount, upload.single("file"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "A CSV or XLSX file is required (field name: file)" });
  }

  // <---- Workspace Upload Scope START ---->
  // Modified by: Amiel Chavez
  // Modified date: 20261122
  const userId = res.locals.account.id;
  const requestedWorkspace = req.body?.workspaceId;
  const workspaceId = requestedWorkspace === undefined ? null : Number(requestedWorkspace);
  if (requestedWorkspace !== undefined &&
      (typeof requestedWorkspace !== "string" || !/^[1-9][0-9]*$/.test(requestedWorkspace) || workspaceId > 2147483647)) {
    return res.status(400).json({ error: "Invalid workspace ID" });
  }
  // <---- Workspace Upload Scope END ---->

  const inputKeyword = req.body?.targetKeyword;
  if (inputKeyword !== undefined &&
      (typeof inputKeyword !== "string" || inputKeyword.trim().length > 250 || inputKeyword.includes("\0"))) {
    return res.status(400).json({ error: "Target keyword must be text up to 250 characters" });
  }
  const targetKeyword = inputKeyword?.trim() || null;

  let parsed;
  try {
    parsed = await parseUrlFile(req.file);
  } catch (err) {
    if (["UNSUPPORTED_FILE_TYPE", "MISSING_URL_COLUMN"].includes(err.code)) {
      return res.status(400).json({ error: err.message });
    }
    return res.status(400).json({ error: "Could not read the uploaded file. Check that it is a valid CSV or XLSX." });
  }

  if (parsed.rows.length === 0) {
    return res.status(400).json({ error: "No URLs found in the uploaded file" });
  }

  // Classify each row: VALID, INVALID, or DUPLICATE (of the first occurrence).
  const firstSeen = new Map(); // fingerprint -> index in `rows`
  const rows = parsed.rows.map((row, index) => {
    const result = normalizeUrl(row.raw);
    if (!result.normalized) {
      return {
        sourceRowNumber: row.rowNumber,
        originalUrl: row.raw,
        normalizedUrl: null,
        urlFingerprint: null,
        inputStatus: "INVALID",
        invalidReason: result.reason,
        isProcessable: false,
        duplicateOfIndex: null,
      };
    }
    const fingerprint = crypto.createHash("sha256").update(result.normalized).digest("hex");
    const canonicalIndex = firstSeen.get(fingerprint);
    if (canonicalIndex === undefined) firstSeen.set(fingerprint, index);
    const isDuplicate = canonicalIndex !== undefined;
    return {
      sourceRowNumber: row.rowNumber,
      originalUrl: row.raw,
      normalizedUrl: result.normalized,
      urlFingerprint: fingerprint,
      inputStatus: isDuplicate ? "DUPLICATE" : "VALID",
      invalidReason: null,
      isProcessable: !isDuplicate,
      duplicateOfIndex: isDuplicate ? canonicalIndex : null,
    };
  });

  const validCount = rows.filter((r) => r.inputStatus === "VALID").length;
  const invalidCount = rows.filter((r) => r.inputStatus === "INVALID").length;
  const duplicateCount = rows.filter((r) => r.inputStatus === "DUPLICATE").length;

  const batch = await prisma.$transaction(
    async (tx) => {
      if (workspaceId !== null) {
        const member = await tx.workspaceMember.findUnique({
          where: { workspaceId_userId: { workspaceId, userId } },
          select: { userId: true, workspace: { select: { status: true } } },
        });
        if (!member) return null;
        // SRS FR-2.6: an archived workspace is read-only (added 20261207).
        if (member.workspace.status === "ARCHIVED") return { archived: true };
      }

      const created = await tx.urlBatch.create({
        data: {
          uploadedByUserId: userId,
          workspaceId,
          targetKeyword,
          batchName: req.file.originalname.replace(/\.[^.]+$/, "").slice(0, 150),
          sourceFilename: req.file.originalname.slice(0, 255),
          sourceFileType: parsed.fileType,
          totalRows: rows.length,
          validCount,
          invalidCount,
          duplicateCount,
        },
      });

      // createManyAndReturn keeps insertion order, so index i = rows[i].
      const inserted = await tx.url.createManyAndReturn({
        data: rows.map((r) => ({
          urlBatchId: created.id,
          sourceRowNumber: r.sourceRowNumber,
          originalUrl: r.originalUrl,
          normalizedUrl: r.normalizedUrl,
          urlFingerprint: r.urlFingerprint,
          inputStatus: r.inputStatus,
          invalidReason: r.invalidReason,
          isProcessable: r.isProcessable,
        })),
        select: { id: true, sourceRowNumber: true },
      });
      const idByRow = new Map(inserted.map((u) => [u.sourceRowNumber, u.id]));

      // Point each duplicate at its first (canonical) occurrence.
      const dupsByCanonical = new Map();
      rows.forEach((r) => {
        if (r.duplicateOfIndex === null) return;
        const canonicalId = idByRow.get(rows[r.duplicateOfIndex].sourceRowNumber);
        const list = dupsByCanonical.get(canonicalId) ?? [];
        list.push(idByRow.get(r.sourceRowNumber));
        dupsByCanonical.set(canonicalId, list);
      });
      for (const [canonicalId, dupIds] of dupsByCanonical) {
        await tx.url.updateMany({
          where: { id: { in: dupIds } },
          data: { duplicateOfUrlId: canonicalId },
        });
      }

      return created;
    },
    { timeout: 30000 }
  );

  if (!batch) return res.status(404).json({ error: "Workspace not found" });
  if (batch.archived) return res.status(409).json({ error: "This workspace is archived and read-only. Save the scan to Personal or restore the workspace." });

  return res.status(201).json({
    batchId: batch.id,
    workspaceId: batch.workspaceId,
    targetKeyword: batch.targetKeyword,
    fileName: batch.sourceFilename,
    fileType: batch.sourceFileType,
    totalUrls: batch.totalRows,
    validCount,
    invalidCount,
    duplicateCount,
  });
});

// <---- Saved Batches START ---->
// Created date: 20261207
// SRS FR-4.1 / UC-02 alternative flow 1: a prepared batch can be kept without
// scanning. GET /api/batches/saved lists the caller's personal batches and the
// batches of their workspaces that have never been scanned, newest first.
router.get("/batches/saved", requireAccount, async (_req, res) => {
  const userId = res.locals.account.id;
  const batches = await prisma.urlBatch.findMany({
    where: {
      scanJobs: { none: {} },
      validCount: { gt: 0 }, // a batch with no usable URL can't be scanned
      OR: [
        { workspaceId: null, uploadedByUserId: userId },
        { workspace: { members: { some: { userId } } } },
      ],
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
    select: {
      id: true,
      batchName: true,
      sourceFilename: true,
      totalRows: true,
      validCount: true,
      invalidCount: true,
      duplicateCount: true,
      targetKeyword: true,
      createdAt: true,
      uploadedByUserId: true,
      workspace: { select: { id: true, name: true, status: true } },
    },
  });
  return res.json({ batches });
});
// <---- Saved Batches END ---->

module.exports = router;

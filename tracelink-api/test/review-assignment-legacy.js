const assert = require("node:assert/strict");

const db = new URL(process.env.DATABASE_URL);
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(db.hostname));
assert.match(db.pathname, /^\/tracelink_d06_test_legacy(?:[a-z0-9]+)?$/);
const prisma = require("../src/lib/prisma");

async function seed() {
  const account = (name) => prisma.user.create({
    data: { email: `${name}@example.test`, fullName: name, passwordHash: "fixture-only" },
  });
  const [owner, active, departed] = await Promise.all(["owner", "active", "departed"].map(account));
  const workspace = await prisma.workspace.create({
    data: { name: "Legacy archive", createdById: owner.id, status: "ARCHIVED", members: { create: [
      { userId: owner.id, role: "OWNER" }, { userId: active.id, role: "MEMBER" },
    ] } },
  });
  const batch = await prisma.urlBatch.create({ data: {
    workspaceId: workspace.id, uploadedByUserId: owner.id, batchName: "Legacy fixtures",
    sourceFilename: "legacy.csv", sourceFileType: "csv",
  } });
  const job = await prisma.scanJob.create({ data: {
    urlBatchId: batch.id, initiatedByUserId: owner.id, totalUrls: 2, scanStatus: "COMPLETED",
  } });

  for (const [index, assignee] of [active, departed].entries()) {
    const url = await prisma.url.create({ data: {
      urlBatchId: batch.id, sourceRowNumber: index + 1, originalUrl: "https://fixture.example.test",
      inputStatus: "VALID",
    } });
    const result = await prisma.scanResult.create({
      data: { scanJobId: job.id, urlId: url.id, checkedAt: new Date("2026-11-01T00:00:00Z") },
    });
    await prisma.$executeRaw`
      INSERT INTO review_assignment (scan_result_id, assignee_user_id, assigned_by_user_id, assigned_at)
      VALUES (${result.id}, ${assignee.id}, ${owner.id}, TIMESTAMP '2026-11-02 00:00:00')
    `;
    await prisma.manualReview.create({ data: {
      scanResultId: result.id, reviewerId: assignee.id, decision: "CONFIRMED", reason: "Pre-D06 fixture",
      createdAt: new Date("2026-11-03T00:00:00Z"),
    } });
  }
  console.log("Seeded two D-05 assignments and two pre-D-06 reviews");
}

async function verify() {
  const [eligible, ineligible] = await prisma.reviewAssignment.findMany({ orderBy: { id: "asc" } });
  assert.equal(await prisma.reviewAssignment.count(), 2);
  assert.equal(eligible.status, "OPEN");
  assert.equal(eligible.assignedAt.toISOString(), "2026-11-02T00:00:00.000Z");
  assert.equal(eligible.completedReviewId, null);
  assert.equal(ineligible.status, "CANCELLED");
  assert.equal(ineligible.cancellationReason, "LEGACY_INELIGIBLE");
  assert.equal(ineligible.completedReviewId, null);
  assert.ok(ineligible.resolvedAt);
  assert.equal(await prisma.manualReview.count(), 2);
  await assert.rejects(prisma.reviewAssignment.create({ data: {
    scanResultId: eligible.scanResultId, assigneeId: eligible.assigneeId, assignedById: eligible.assignedById,
  } }), { code: "P2002" });
  const wrongReview = await prisma.manualReview.findFirstOrThrow({ where: { scanResultId: ineligible.scanResultId } });
  await assert.rejects(prisma.reviewAssignment.update({
    where: { id: eligible.id }, data: {
      status: "COMPLETED", completedReviewId: wrongReview.id,
      resolvedById: eligible.assigneeId, resolvedAt: new Date(),
    },
  }), { code: "P2003" });
  console.log("Verified preserved legacy routing and reviews, duplicate-open rejection and completion foreign key");
}

const operation = { seed, verify }[process.argv[2]];
assert.ok(operation, "Pass seed before applying D-06 or verify afterward");
operation().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());

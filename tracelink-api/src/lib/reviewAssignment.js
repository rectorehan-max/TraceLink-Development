function cancelAssignments(tx, scope, reason, actorId, now = new Date()) {
  return tx.reviewAssignment.updateMany({
    where: { ...scope, status: "OPEN" },
    data: { status: "CANCELLED", cancellationReason: reason, resolvedAt: now, resolvedById: actorId },
  });
}

function completeAssignment(tx, review) {
  return tx.reviewAssignment.updateMany({
    where: { scanResultId: review.scanResultId, assigneeId: review.reviewerId, status: "OPEN" },
    data: {
      status: "COMPLETED",
      completedReviewId: review.id,
      resolvedAt: review.createdAt,
      resolvedById: review.reviewerId,
    },
  });
}

module.exports = { cancelAssignments, completeAssignment };

const reviewOrder = { id: "desc" };

function effectiveStatus(automatedStatus, latestReview) {
  return latestReview?.decision === "OVERRIDDEN"
    ? latestReview.overrideStatus ?? automatedStatus
    : automatedStatus;
}

// Fetch one review per result from this job, using the existing
// manual_review(scan_result_id, manual_review_id) index.
function latestJobReviews(prisma, jobId) {
  return prisma.$queryRaw`
    SELECT result.scan_result_id AS "scanResultId",
           review.manual_review_id AS "id",
           review.reviewer_user_id AS "reviewerId",
           review.decision::text AS "decision",
           review.override_status AS "overrideStatus",
           review.created_at AS "createdAt"
    FROM scan_result AS result
    CROSS JOIN LATERAL (
      SELECT manual_review_id, reviewer_user_id, decision, override_status, created_at
      FROM manual_review
      WHERE scan_result_id = result.scan_result_id
      ORDER BY manual_review_id DESC
      LIMIT 1
    ) AS review
    WHERE result.scan_job_id = ${jobId} AND result.checked_at IS NOT NULL
  `;
}

module.exports = { reviewOrder, effectiveStatus, latestJobReviews };

const { Prisma } = require("@prisma/client");
const prisma = require("./prisma");
const { accessibleJobWhere } = require("./scanAuthorization");

const MAX_JOBS = 15;

function parseCohort(value) {
  if (typeof value !== "string" || value.length > MAX_JOBS * 11 - 1) return null;
  const ids = value.split(",").map((id) => /^[1-9][0-9]{0,9}$/.test(id) ? Number(id) : 0);
  return ids.length <= MAX_JOBS && ids.every((id) => id > 0 && id <= 2147483647) &&
    new Set(ids).size === ids.length ? ids : null;
}

async function checkedBuckets(tx, ids) {
  if (!ids.length) return [];
  return tx.$queryRaw`
    WITH latest_results AS (
      SELECT DISTINCT ON (scan_job_id, url_id)
        scan_job_id, url_id, scan_result_id, checked_at, technical_status, failure_type
      FROM scan_result
      WHERE scan_job_id IN (${Prisma.join(ids)})
      ORDER BY scan_job_id, url_id, scan_result_id DESC
    ), checked AS (
      SELECT r.scan_job_id AS job_id,
             COALESCE(NULLIF(r.technical_status, ''), 'UNKNOWN') AS original,
             COALESCE(NULLIF(CASE WHEN review.decision = 'OVERRIDDEN'
               THEN COALESCE(review.override_status, r.technical_status)
               ELSE r.technical_status END, ''), 'UNKNOWN') AS effective,
             NULLIF(r.failure_type, '') AS failure_type,
             p.analysis_status, COALESCE(p.title, '') = '' AS missing_title,
             COALESCE(p.meta_description, '') = '' AS missing_description,
             CASE jsonb_typeof(p.headings #> '{counts,h1}')
               WHEN 'number' THEN (p.headings #>> '{counts,h1}')::numeric
               WHEN 'boolean' THEN CASE WHEN p.headings #>> '{counts,h1}' = 'true' THEN 1 ELSE NULL END
               WHEN 'string' THEN CASE WHEN (p.headings #>> '{counts,h1}') ~ '^[0-9]{1,18}$'
                 THEN (p.headings #>> '{counts,h1}')::numeric ELSE NULL END
               ELSE 0 END AS h1_numeric,
             COALESCE(jsonb_typeof(p.headings #> '{counts,h1}'), 'null') IN ('null', 'number') AS h1_can_be_missing,
             a.evaluation_status::text AS evaluation, a.relevance::text, a.quality::text,
             a.keyword_alignment::text, a.spam_signals::text
      FROM scan_job j
      JOIN latest_results r ON r.scan_job_id = j.scan_job_id
      JOIN url u ON u.url_id = r.url_id AND u.url_batch_id = j.url_batch_id
      LEFT JOIN LATERAL (
        SELECT decision, override_status FROM manual_review
        WHERE scan_result_id = r.scan_result_id
        ORDER BY manual_review_id DESC LIMIT 1
      ) review ON true
      LEFT JOIN page_analysis p ON p.scan_result_id = r.scan_result_id
      LEFT JOIN ai_evaluation a ON a.page_analysis_id = p.page_analysis_id
      WHERE u.input_status = 'VALID' AND r.checked_at IS NOT NULL
        AND r.technical_status IS DISTINCT FROM 'PENDING'
        AND (cardinality(j.selected_url_ids) = 0 OR NOT u.is_processable
          OR u.url_id = ANY(j.selected_url_ids))
        AND r.technical_status IS DISTINCT FROM 'NOT_SELECTED'
    ), groups AS (
      SELECT *, count(*) AS observations
      FROM checked
      GROUP BY job_id, original, effective, failure_type, analysis_status,
        missing_title, missing_description, h1_numeric, h1_can_be_missing,
        evaluation, relevance, quality, keyword_alignment, spam_signals
    )
    SELECT job_id AS "jobId", metric, label, sum(observations)::int AS count
    FROM groups
    CROSS JOIN LATERAL (VALUES
      ('coverage', 'checkedRows'),
      ('coverage', CASE WHEN analysis_status IS NOT NULL THEN 'analyzedRows' END),
      ('coverage', CASE WHEN evaluation = 'COMPLETED' THEN 'evaluationCompletedRows' END),
      ('originalStatuses', original),
      ('effectiveStatuses', effective),
      ('originalFailureTypes', failure_type),
      ('findings', CASE WHEN analysis_status = 'FAILED' THEN 'ANALYSIS_FAILED' END),
      ('findings', CASE WHEN analysis_status <> 'FAILED' AND missing_title THEN 'MISSING_TITLE' END),
      ('findings', CASE WHEN analysis_status <> 'FAILED' AND missing_description THEN 'MISSING_META_DESCRIPTION' END),
      ('findings', CASE WHEN analysis_status <> 'FAILED' AND h1_can_be_missing AND h1_numeric = 0 THEN 'MISSING_H1' END),
      ('findings', CASE WHEN analysis_status <> 'FAILED' AND h1_numeric > 1 THEN 'MULTIPLE_H1' END),
      ('findings', CASE WHEN analysis_status = 'INSUFFICIENT_CONTENT' THEN 'INSUFFICIENT_CONTENT' END),
      ('evaluations', 'EVALUATION:' || COALESCE(evaluation, 'NONE')),
      ('evaluations', 'RELEVANCE:' || relevance),
      ('evaluations', 'QUALITY:' || quality),
      ('evaluations', 'ALIGNMENT:' || keyword_alignment),
      ('evaluations', 'SPAM:' || spam_signals)
    ) AS bucket(metric, label)
    WHERE label IS NOT NULL
    GROUP BY job_id, metric, label
  `;
}

async function getCohortAnalytics(userId, ids) {
  return prisma.$transaction(async (tx) => {
    const jobs = await tx.scanJob.findMany({
      where: { ...accessibleJobWhere(userId), id: { in: ids } },
      select: {
        id: true, scanStatus: true, totalUrls: true,
        batch: { select: { validCount: true, _count: { select: { urls: true } } } },
      },
    });
    const byId = new Map(jobs.map((job) => [job.id, {
      jobId: job.id,
      status: job.scanStatus,
      coverage: {
        uploadedRows: job.batch._count.urls, eligibleRows: job.batch.validCount,
        selectedRows: job.totalUrls, checkedRows: 0, analyzedRows: 0, evaluationCompletedRows: 0,
      },
      originalStatuses: Object.create(null),
      effectiveStatuses: Object.create(null),
      findings: Object.create(null),
      evaluations: Object.create(null),
      originalFailureTypes: Object.create(null),
    }]));

    for (const { jobId, metric, label, count } of await checkedBuckets(tx, [...byId.keys()])) {
      byId.get(jobId)[metric][label] = count;
    }
    return {
      jobs: ids.map((jobId) => byId.get(jobId)).filter(Boolean).map((job) => ({
        ...job,
        partial: job.status !== "COMPLETED" || job.coverage.checkedRows < job.coverage.selectedRows,
      })),
      unavailableJobIds: ids.filter((id) => !byId.has(id)),
    };
  }, { isolationLevel: "RepeatableRead" });
}

module.exports = { getCohortAnalytics, parseCohort };

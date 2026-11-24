-- Author: Amiel Chavez
-- Created date: 20261122
-- <---- Manual Review Migration START ---->
-- CreateEnum
CREATE TYPE "ManualReviewDecision" AS ENUM ('CONFIRMED', 'OVERRIDDEN');

-- CreateTable
CREATE TABLE "manual_review" (
    "manual_review_id" SERIAL NOT NULL,
    "scan_result_id" INTEGER NOT NULL,
    "reviewer_user_id" INTEGER NOT NULL,
    "decision" "ManualReviewDecision" NOT NULL,
    "reason" VARCHAR(1000) NOT NULL,
    "override_status" VARCHAR(50),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "manual_review_pkey" PRIMARY KEY ("manual_review_id")
);

-- CreateIndex
CREATE INDEX "manual_review_scan_result_id_manual_review_id_idx" ON "manual_review"("scan_result_id", "manual_review_id");

-- CreateIndex
CREATE INDEX "manual_review_reviewer_user_id_idx" ON "manual_review"("reviewer_user_id");

-- AddForeignKey
ALTER TABLE "manual_review" ADD CONSTRAINT "manual_review_scan_result_id_fkey" FOREIGN KEY ("scan_result_id") REFERENCES "scan_result"("scan_result_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manual_review" ADD CONSTRAINT "manual_review_reviewer_user_id_fkey" FOREIGN KEY ("reviewer_user_id") REFERENCES "user"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- <---- Manual Review Migration END ---->

-- Author: Amiel Chavez
-- Created date: 20261122
-- <---- Review Assignment Migration START ---->
-- CreateTable
CREATE TABLE "review_assignment" (
    "review_assignment_id" SERIAL NOT NULL,
    "scan_result_id" INTEGER NOT NULL,
    "assignee_user_id" INTEGER NOT NULL,
    "assigned_by_user_id" INTEGER NOT NULL,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "review_assignment_pkey" PRIMARY KEY ("review_assignment_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "review_assignment_scan_result_id_key" ON "review_assignment"("scan_result_id");

-- CreateIndex
CREATE INDEX "review_assignment_assignee_user_id_idx" ON "review_assignment"("assignee_user_id");

-- AddForeignKey
ALTER TABLE "review_assignment" ADD CONSTRAINT "review_assignment_scan_result_id_fkey" FOREIGN KEY ("scan_result_id") REFERENCES "scan_result"("scan_result_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_assignment" ADD CONSTRAINT "review_assignment_assignee_user_id_fkey" FOREIGN KEY ("assignee_user_id") REFERENCES "user"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_assignment" ADD CONSTRAINT "review_assignment_assigned_by_user_id_fkey" FOREIGN KEY ("assigned_by_user_id") REFERENCES "user"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- <---- Review Assignment Migration END ---->

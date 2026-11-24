-- Author: Amiel Chavez
-- Created date: 20261122
-- <---- Scan Retry Migration START ---->
-- AlterTable
ALTER TABLE "scan_job" ADD COLUMN     "retry_of_job_id" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "scan_job_retry_of_job_id_key" ON "scan_job"("retry_of_job_id");

-- AddForeignKey
ALTER TABLE "scan_job" ADD CONSTRAINT "scan_job_retry_of_job_id_fkey" FOREIGN KEY ("retry_of_job_id") REFERENCES "scan_job"("scan_job_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- <---- Scan Retry Migration END ---->

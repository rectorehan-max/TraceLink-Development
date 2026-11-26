-- Author: Amiel Chavez
-- Created date: 20261122
-- <---- Scan Cache Migration START ---->
-- AlterTable
ALTER TABLE "scan_result" ADD COLUMN     "cache_hit" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "scan_result_url_id_checked_at_idx" ON "scan_result"("url_id", "checked_at");

-- <---- Scan Cache Migration END ---->

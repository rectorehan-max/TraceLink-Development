-- Author: Amiel Chavez
-- Created date: 20261122
-- <---- Shared Scan Migration START ---->
-- AlterTable
ALTER TABLE "url_batch" ADD COLUMN     "workspace_id" INTEGER;

-- CreateIndex
CREATE INDEX "url_batch_workspace_id_idx" ON "url_batch"("workspace_id");

-- AddForeignKey
ALTER TABLE "url_batch" ADD CONSTRAINT "url_batch_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- <---- Shared Scan Migration END ---->

-- Created date: 20261207
-- SRS v0.3 FR-8.2: support tickets record an issue type, a severity and an
-- optional workspace. Additive; existing tickets become OTHER / MEDIUM.
-- <---- Support Ticket Details Migration START ---->
-- CreateEnum
CREATE TYPE "TicketSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- AlterTable
ALTER TABLE "support_ticket" ADD COLUMN     "issue_type" VARCHAR(40) NOT NULL DEFAULT 'OTHER',
ADD COLUMN     "severity" "TicketSeverity" NOT NULL DEFAULT 'MEDIUM',
ADD COLUMN     "workspace_id" INTEGER;

-- AddForeignKey
ALTER TABLE "support_ticket" ADD CONSTRAINT "support_ticket_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("workspace_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- <---- Support Ticket Details Migration END ---->

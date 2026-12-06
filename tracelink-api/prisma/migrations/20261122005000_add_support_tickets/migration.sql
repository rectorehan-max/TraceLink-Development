-- Author: Amiel Chavez
-- Created date: 20261122
-- <---- Support Ticket Migration START ---->
-- CreateEnum
CREATE TYPE "InternalRole" AS ENUM ('USER', 'SUPPORT');

-- CreateEnum
CREATE TYPE "SupportTicketStatus" AS ENUM ('OPEN', 'ASSIGNED', 'RESOLVED');

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "internal_role" "InternalRole" NOT NULL DEFAULT 'USER';

-- CreateTable
CREATE TABLE "support_ticket" (
    "support_ticket_id" SERIAL NOT NULL,
    "requester_user_id" INTEGER NOT NULL,
    "assignee_user_id" INTEGER,
    "subject" VARCHAR(150) NOT NULL,
    "description" VARCHAR(4000) NOT NULL,
    "status" "SupportTicketStatus" NOT NULL DEFAULT 'OPEN',
    "resolution" VARCHAR(4000),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "support_ticket_pkey" PRIMARY KEY ("support_ticket_id")
);

-- CreateIndex
CREATE INDEX "support_ticket_requester_user_id_support_ticket_id_idx" ON "support_ticket"("requester_user_id", "support_ticket_id");

-- CreateIndex
CREATE INDEX "support_ticket_assignee_user_id_idx" ON "support_ticket"("assignee_user_id");

-- AddForeignKey
ALTER TABLE "support_ticket" ADD CONSTRAINT "support_ticket_requester_user_id_fkey" FOREIGN KEY ("requester_user_id") REFERENCES "user"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_ticket" ADD CONSTRAINT "support_ticket_assignee_user_id_fkey" FOREIGN KEY ("assignee_user_id") REFERENCES "user"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- <---- Support Ticket Migration END ---->

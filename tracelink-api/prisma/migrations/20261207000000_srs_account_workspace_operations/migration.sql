-- Created date: 20261207
-- SRS v0.3: FR-1.4 password reset, FR-1.6/1.7 archive and delete account,
-- FR-2.1/2.4/2.6 workspace details and archive, FR-8.2 ticket escalation.
-- Additive only: no existing column or value changes.
-- <---- SRS Account, Workspace and Operations Migration START ---->
-- CreateEnum
CREATE TYPE "WorkspaceStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- AlterEnum
ALTER TYPE "AccountStatus" ADD VALUE 'DELETED';

-- AlterTable
ALTER TABLE "support_ticket" ADD COLUMN     "escalated_at" TIMESTAMP(3),
ADD COLUMN     "escalated_by_user_id" INTEGER,
ADD COLUMN     "escalated_to_role" "InternalRole",
ADD COLUMN     "escalation_note" VARCHAR(2000);

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "status_changed_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "workspace" ADD COLUMN     "archived_at" TIMESTAMP(3),
ADD COLUMN     "description" VARCHAR(1000),
ADD COLUMN     "team_name" VARCHAR(150),
ADD COLUMN     "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "workspace_status" "WorkspaceStatus" NOT NULL DEFAULT 'ACTIVE';

-- CreateTable
CREATE TABLE "password_reset_token" (
    "password_reset_id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_token_pkey" PRIMARY KEY ("password_reset_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "password_reset_token_token_hash_key" ON "password_reset_token"("token_hash");

-- CreateIndex
CREATE INDEX "password_reset_token_user_id_idx" ON "password_reset_token"("user_id");

-- CreateIndex
CREATE INDEX "support_ticket_escalated_to_role_status_idx" ON "support_ticket"("escalated_to_role", "status");

-- AddForeignKey
ALTER TABLE "support_ticket" ADD CONSTRAINT "support_ticket_escalated_by_user_id_fkey" FOREIGN KEY ("escalated_by_user_id") REFERENCES "user"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_reset_token" ADD CONSTRAINT "password_reset_token_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- <---- SRS Account, Workspace and Operations Migration END ---->

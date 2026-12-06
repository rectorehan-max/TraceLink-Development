-- Author: Amiel Chavez
-- Created date: 20261122
-- <---- Workspace Invitation Migration START ---->
-- CreateTable
CREATE TABLE "workspace_invite" (
    "workspace_invite_id" SERIAL NOT NULL,
    "workspace_id" INTEGER NOT NULL,
    "invitee_user_id" INTEGER NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "accepted_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),

    CONSTRAINT "workspace_invite_pkey" PRIMARY KEY ("workspace_invite_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "workspace_invite_token_hash_key" ON "workspace_invite"("token_hash");

-- CreateIndex
CREATE INDEX "workspace_invite_workspace_id_invitee_user_id_idx" ON "workspace_invite"("workspace_id", "invitee_user_id");

-- AddForeignKey
ALTER TABLE "workspace_invite" ADD CONSTRAINT "workspace_invite_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_invite" ADD CONSTRAINT "workspace_invite_invitee_user_id_fkey" FOREIGN KEY ("invitee_user_id") REFERENCES "user"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- <---- Workspace Invitation Migration END ---->

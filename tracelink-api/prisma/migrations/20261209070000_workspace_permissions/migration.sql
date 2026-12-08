ALTER TABLE "workspace"
  ADD COLUMN "member_can_submit_scans" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "member_can_refresh_scans" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "member_can_review" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "member_can_export" BOOLEAN NOT NULL DEFAULT true;

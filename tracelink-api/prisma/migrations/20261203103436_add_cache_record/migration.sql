-- CreateEnum
CREATE TYPE "CacheStatus" AS ENUM ('FRESH', 'STALE');

-- CreateTable
CREATE TABLE "cache_record" (
    "cache_record_id" SERIAL NOT NULL,
    "scope_key" VARCHAR(32) NOT NULL,
    "workspace_id" INTEGER,
    "owner_user_id" INTEGER,
    "url_fingerprint" VARCHAR(64) NOT NULL,
    "normalized_url" TEXT NOT NULL,
    "scan_result_id" INTEGER NOT NULL,
    "cache_status" "CacheStatus" NOT NULL DEFAULT 'FRESH',
    "checked_at" TIMESTAMP(3) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "stale_reason" VARCHAR(100),
    "marked_stale_by_user_id" INTEGER,
    "marked_stale_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cache_record_pkey" PRIMARY KEY ("cache_record_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cache_record_scan_result_id_key" ON "cache_record"("scan_result_id");

-- CreateIndex
CREATE INDEX "cache_record_workspace_id_cache_status_expires_at_idx" ON "cache_record"("workspace_id", "cache_status", "expires_at");

-- CreateIndex
CREATE INDEX "cache_record_owner_user_id_cache_status_expires_at_idx" ON "cache_record"("owner_user_id", "cache_status", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "cache_record_scope_key_url_fingerprint_key" ON "cache_record"("scope_key", "url_fingerprint");

-- AddForeignKey
ALTER TABLE "cache_record" ADD CONSTRAINT "cache_record_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cache_record" ADD CONSTRAINT "cache_record_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "user"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cache_record" ADD CONSTRAINT "cache_record_scan_result_id_fkey" FOREIGN KEY ("scan_result_id") REFERENCES "scan_result"("scan_result_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cache_record" ADD CONSTRAINT "cache_record_marked_stale_by_user_id_fkey" FOREIGN KEY ("marked_stale_by_user_id") REFERENCES "user"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

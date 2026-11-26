-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'ARCHIVED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "BatchStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "UrlInputStatus" AS ENUM ('VALID', 'INVALID', 'DUPLICATE');

-- CreateEnum
CREATE TYPE "ScanStatus" AS ENUM ('QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "user" (
    "user_id" SERIAL NOT NULL,
    "full_name" VARCHAR(150) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "account_status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "email_verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "url_batch" (
    "url_batch_id" SERIAL NOT NULL,
    "uploaded_by_user_id" INTEGER NOT NULL,
    "batch_name" VARCHAR(150) NOT NULL,
    "source_filename" VARCHAR(255) NOT NULL,
    "source_file_type" VARCHAR(20) NOT NULL,
    "total_rows" INTEGER NOT NULL DEFAULT 0,
    "valid_count" INTEGER NOT NULL DEFAULT 0,
    "invalid_count" INTEGER NOT NULL DEFAULT 0,
    "duplicate_count" INTEGER NOT NULL DEFAULT 0,
    "batch_status" "BatchStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "url_batch_pkey" PRIMARY KEY ("url_batch_id")
);

-- CreateTable
CREATE TABLE "url" (
    "url_id" SERIAL NOT NULL,
    "url_batch_id" INTEGER NOT NULL,
    "duplicate_of_url_id" INTEGER,
    "source_row_number" INTEGER NOT NULL,
    "original_url" TEXT NOT NULL,
    "normalized_url" TEXT,
    "url_fingerprint" VARCHAR(64),
    "input_status" "UrlInputStatus" NOT NULL,
    "invalid_reason" VARCHAR(255),
    "is_processable" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "url_pkey" PRIMARY KEY ("url_id")
);

-- CreateTable
CREATE TABLE "scan_job" (
    "scan_job_id" SERIAL NOT NULL,
    "url_batch_id" INTEGER NOT NULL,
    "initiated_by_user_id" INTEGER NOT NULL,
    "scan_status" "ScanStatus" NOT NULL DEFAULT 'QUEUED',
    "total_urls" INTEGER NOT NULL,
    "processed_count" INTEGER NOT NULL DEFAULT 0,
    "success_count" INTEGER NOT NULL DEFAULT 0,
    "failed_count" INTEGER NOT NULL DEFAULT 0,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scan_job_pkey" PRIMARY KEY ("scan_job_id")
);

-- CreateTable
CREATE TABLE "scan_result" (
    "scan_result_id" SERIAL NOT NULL,
    "scan_job_id" INTEGER NOT NULL,
    "url_id" INTEGER NOT NULL,
    "technical_status" VARCHAR(50),
    "http_status_code" INTEGER,
    "final_url" TEXT,
    "redirect_count" INTEGER NOT NULL DEFAULT 0,
    "failure_type" VARCHAR(100),
    "failure_detail" TEXT,
    "response_time_ms" INTEGER,
    "content_type" VARCHAR(120),
    "checked_at" TIMESTAMP(3),

    CONSTRAINT "scan_result_pkey" PRIMARY KEY ("scan_result_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");

-- CreateIndex
CREATE INDEX "url_batch_uploaded_by_user_id_idx" ON "url_batch"("uploaded_by_user_id");

-- CreateIndex
CREATE INDEX "url_url_batch_id_idx" ON "url"("url_batch_id");

-- CreateIndex
CREATE INDEX "url_url_fingerprint_idx" ON "url"("url_fingerprint");

-- CreateIndex
CREATE INDEX "scan_job_url_batch_id_idx" ON "scan_job"("url_batch_id");

-- CreateIndex
CREATE INDEX "scan_result_scan_job_id_idx" ON "scan_result"("scan_job_id");

-- CreateIndex
CREATE INDEX "scan_result_url_id_idx" ON "scan_result"("url_id");

-- AddForeignKey
ALTER TABLE "url_batch" ADD CONSTRAINT "url_batch_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "user"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "url" ADD CONSTRAINT "url_url_batch_id_fkey" FOREIGN KEY ("url_batch_id") REFERENCES "url_batch"("url_batch_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "url" ADD CONSTRAINT "url_duplicate_of_url_id_fkey" FOREIGN KEY ("duplicate_of_url_id") REFERENCES "url"("url_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scan_job" ADD CONSTRAINT "scan_job_url_batch_id_fkey" FOREIGN KEY ("url_batch_id") REFERENCES "url_batch"("url_batch_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scan_job" ADD CONSTRAINT "scan_job_initiated_by_user_id_fkey" FOREIGN KEY ("initiated_by_user_id") REFERENCES "user"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scan_result" ADD CONSTRAINT "scan_result_scan_job_id_fkey" FOREIGN KEY ("scan_job_id") REFERENCES "scan_job"("scan_job_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scan_result" ADD CONSTRAINT "scan_result_url_id_fkey" FOREIGN KEY ("url_id") REFERENCES "url"("url_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Author: Amiel Chavez
-- Created date: 20261118

-- <---- Page Analysis Table START ---->
CREATE TABLE "page_analysis" (
    "page_analysis_id" SERIAL NOT NULL,
    "scan_result_id" INTEGER NOT NULL,
    "analysis_status" VARCHAR(50) NOT NULL,
    "title" TEXT,
    "meta_description" TEXT,
    "headings" JSONB,
    "link_count" INTEGER,
    "form_count" INTEGER,
    "text_excerpt" TEXT,
    "content_fingerprint" VARCHAR(64),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "page_analysis_pkey" PRIMARY KEY ("page_analysis_id")
);

CREATE UNIQUE INDEX "page_analysis_scan_result_id_key" ON "page_analysis"("scan_result_id");

ALTER TABLE "page_analysis" ADD CONSTRAINT "page_analysis_scan_result_id_fkey"
    FOREIGN KEY ("scan_result_id") REFERENCES "scan_result"("scan_result_id") ON DELETE CASCADE ON UPDATE CASCADE;
-- <---- Page Analysis Table END ---->

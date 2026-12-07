-- Author: Amiel Chavez
-- Created date: 20261119

-- <---- AI Evaluation Migration START ---->
-- CreateEnum
CREATE TYPE "AiEvaluationStatus" AS ENUM ('COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "AiRelevance" AS ENUM ('RELEVANT', 'PARTIAL', 'IRRELEVANT');

-- CreateEnum
CREATE TYPE "AiContentQuality" AS ENUM ('GOOD', 'FAIR', 'POOR');

-- CreateEnum
CREATE TYPE "AiKeywordAlignment" AS ENUM ('ALIGNED', 'PARTIAL', 'NOT_ALIGNED');

-- CreateEnum
CREATE TYPE "AiSpamSignals" AS ENUM ('PRESENT', 'ABSENT');

-- CreateTable
CREATE TABLE "ai_evaluation" (
    "ai_evaluation_id" SERIAL NOT NULL,
    "page_analysis_id" INTEGER NOT NULL,
    "target_keyword" TEXT NOT NULL,
    "evaluation_status" "AiEvaluationStatus" NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "relevance" "AiRelevance",
    "quality" "AiContentQuality",
    "keyword_alignment" "AiKeywordAlignment",
    "spam_signals" "AiSpamSignals",
    "explanation" TEXT,
    "recommendation" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_evaluation_pkey" PRIMARY KEY ("ai_evaluation_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ai_evaluation_page_analysis_id_key" ON "ai_evaluation"("page_analysis_id");

-- AddForeignKey
ALTER TABLE "ai_evaluation" ADD CONSTRAINT "ai_evaluation_page_analysis_id_fkey" FOREIGN KEY ("page_analysis_id") REFERENCES "page_analysis"("page_analysis_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- <---- AI Evaluation Migration END ---->

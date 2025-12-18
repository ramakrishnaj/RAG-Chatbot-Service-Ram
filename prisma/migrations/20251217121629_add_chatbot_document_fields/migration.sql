/*
  Warnings:

  - Added the required column `added_by` to the `chatbot_documents` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "chatbot_documents" ADD COLUMN     "added_by" TEXT NOT NULL,
ADD COLUMN     "config" JSONB NOT NULL DEFAULT '{}';

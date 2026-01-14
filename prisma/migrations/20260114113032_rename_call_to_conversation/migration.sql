/*
  Warnings:

  - You are about to drop the column `call_successful` on the `conversation_analyses` table. All the data in the column will be lost.
  - You are about to drop the column `call_summary` on the `conversation_analyses` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "conversation_analyses" DROP COLUMN "call_successful",
DROP COLUMN "call_summary",
ADD COLUMN     "conversation_successful" BOOLEAN,
ADD COLUMN     "conversation_summary" TEXT;

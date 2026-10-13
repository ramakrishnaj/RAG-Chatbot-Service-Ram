-- CreateEnum
CREATE TYPE "HandoffStatus" AS ENUM ('NONE', 'REQUESTED', 'ACTIVE');

-- AlterEnum
ALTER TYPE "MessageSender" ADD VALUE 'AGENT';

-- AlterTable
ALTER TABLE "conversations" ADD COLUMN     "assigned_agent_id" TEXT,
ADD COLUMN     "assigned_agent_name" VARCHAR(100),
ADD COLUMN     "handoff_accepted_at" TIMESTAMP(3),
ADD COLUMN     "handoff_requested_at" TIMESTAMP(3),
ADD COLUMN     "handoff_status" "HandoffStatus" NOT NULL DEFAULT 'NONE';

-- CreateIndex
CREATE INDEX "conversations_chatbot_id_handoff_status_idx" ON "conversations"("chatbot_id", "handoff_status");


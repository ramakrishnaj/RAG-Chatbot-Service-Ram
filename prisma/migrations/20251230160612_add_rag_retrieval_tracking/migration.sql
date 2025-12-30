-- CreateEnum
CREATE TYPE "RAGRetrievalStatus" AS ENUM ('PENDING', 'SUCCESS', 'FAILED');

-- CreateTable
CREATE TABLE "rag_retrievals" (
    "id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "message_id" TEXT NOT NULL,
    "chatbot_id" TEXT NOT NULL,
    "query" TEXT NOT NULL,
    "retrievedChunks" JSONB NOT NULL DEFAULT '[]',
    "total_documents_searched" INTEGER NOT NULL DEFAULT 0,
    "total_chunks_retrieved" INTEGER NOT NULL DEFAULT 0,
    "average_similarity" DOUBLE PRECISION,
    "context_length" INTEGER NOT NULL DEFAULT 0,
    "status" "RAGRetrievalStatus" NOT NULL DEFAULT 'PENDING',
    "duration" INTEGER,
    "error" TEXT,

    CONSTRAINT "rag_retrievals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "rag_retrievals_message_id_idx" ON "rag_retrievals"("message_id");

-- CreateIndex
CREATE INDEX "rag_retrievals_chatbot_id_created_at_idx" ON "rag_retrievals"("chatbot_id", "created_at");

-- CreateIndex
CREATE INDEX "rag_retrievals_created_at_idx" ON "rag_retrievals"("created_at");

-- AddForeignKey
ALTER TABLE "rag_retrievals" ADD CONSTRAINT "rag_retrievals_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rag_retrievals" ADD CONSTRAINT "rag_retrievals_chatbot_id_fkey" FOREIGN KEY ("chatbot_id") REFERENCES "chatbots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

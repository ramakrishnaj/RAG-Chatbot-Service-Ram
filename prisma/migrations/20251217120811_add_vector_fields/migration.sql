-- AlterTable
ALTER TABLE "documents" ADD COLUMN     "embedding_model" VARCHAR(100),
ADD COLUMN     "vector_count" INTEGER NOT NULL DEFAULT 0;

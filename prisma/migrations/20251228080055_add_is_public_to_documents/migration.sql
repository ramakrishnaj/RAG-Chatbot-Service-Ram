-- AlterTable
ALTER TABLE "documents" ADD COLUMN     "is_public" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "documents_is_public_status_idx" ON "documents"("is_public", "status");

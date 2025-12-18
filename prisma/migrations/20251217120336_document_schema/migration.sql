/*
  Warnings:

  - Added the required column `file_name` to the `documents` table without a default value. This is not possible if the table is not empty.
  - Added the required column `file_size` to the `documents` table without a default value. This is not possible if the table is not empty.
  - Added the required column `storage_bucket` to the `documents` table without a default value. This is not possible if the table is not empty.
  - Added the required column `storage_key` to the `documents` table without a default value. This is not possible if the table is not empty.

*/
-- AlterEnum
ALTER TYPE "DocumentStatus" ADD VALUE 'UPLOADED';

-- AlterTable
ALTER TABLE "documents" ADD COLUMN     "description" TEXT,
ADD COLUMN     "file_name" VARCHAR(255) NOT NULL,
ADD COLUMN     "file_size" INTEGER NOT NULL,
ADD COLUMN     "processing_metadata" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "storage_bucket" VARCHAR(100) NOT NULL,
ADD COLUMN     "storage_key" TEXT NOT NULL,
ADD COLUMN     "tags" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "title" VARCHAR(255);

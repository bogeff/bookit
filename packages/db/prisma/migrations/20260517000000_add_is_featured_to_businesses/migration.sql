-- AlterTable: add is_featured flag to businesses
ALTER TABLE "businesses" ADD COLUMN "is_featured" BOOLEAN NOT NULL DEFAULT false;

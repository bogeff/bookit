-- AlterTable: add is_popular to subscription_models
ALTER TABLE "subscription_models" ADD COLUMN "is_popular" BOOLEAN NOT NULL DEFAULT false;

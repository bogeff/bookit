-- AlterTable: add sort_order to subscription_models
ALTER TABLE "subscription_models" ADD COLUMN "sort_order" INTEGER NOT NULL DEFAULT 0;

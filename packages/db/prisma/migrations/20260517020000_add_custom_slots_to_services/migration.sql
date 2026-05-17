-- AlterTable: add custom_slots JSONB column to services
ALTER TABLE "services" ADD COLUMN "custom_slots" JSONB;

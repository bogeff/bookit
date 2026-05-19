-- AlterTable: add optional end_date to business_closures for date-range blocked periods
ALTER TABLE "business_closures" ADD COLUMN "end_date" DATE;

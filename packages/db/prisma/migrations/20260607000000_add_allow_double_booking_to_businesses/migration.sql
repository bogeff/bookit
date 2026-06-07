-- AlterTable: add allow_double_booking flag to businesses.
-- Default false → each slot is taken by a single customer (no overbooking).
ALTER TABLE "businesses" ADD COLUMN "allow_double_booking" BOOLEAN NOT NULL DEFAULT false;

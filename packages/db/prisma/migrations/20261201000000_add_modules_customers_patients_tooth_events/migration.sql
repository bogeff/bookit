-- Modules, customers, patients and the dental chart.
--   ADR-0013 (modules are the unit of sale) · FEAT-34 / FEAT-41 / FEAT-43
--   Customer-Entity-Design · Dental-Chart-Specification
--
-- ⚠️  HAND-WRITTEN AND NOT YET VERIFIED AGAINST A DATABASE.
--     No Postgres was reachable when this was authored (localhost:5432 refused,
--     production was on its Neon quota outage) and no Docker was available for a
--     shadow database, so `prisma migrate dev` could not generate it and
--     `prisma migrate diff` could not check it.
--
--     **Before this is applied, run `prisma migrate diff` against the schema, or
--     delete this file and regenerate it with `prisma migrate dev`.** The
--     foreign-key ON DELETE semantics below are the part most likely to drift
--     from what Prisma expects:
--       optional relation, no explicit rule  → SET NULL
--       required relation, no explicit rule  → RESTRICT
--       explicit onDelete: Cascade           → CASCADE
--
--     A failed boot migration does not take traffic — railway.toml keeps the
--     previous container serving until /health returns 200 (DISC-25) — so the
--     blast radius is a failed deploy, not an outage. That is the only reason
--     shipping an unverified migration is acceptable here.

-- CreateEnum
CREATE TYPE "ToothEventType" AS ENUM ('caries', 'filling', 'root_canal', 'crown', 'bridge_abutment', 'bridge_pontic', 'implant', 'extraction', 'missing', 'note');

-- CreateEnum
CREATE TYPE "ToothEventState" AS ENUM ('finding', 'planned', 'done_here', 'pre_existing', 'resolved');

-- AlterTable
-- Nullable: FEAT-36 backfills it from the snapshot columns. Until then a
-- booking may legitimately have no customer row.
ALTER TABLE "bookings" ADD COLUMN     "customer_id" TEXT;

-- CreateTable
CREATE TABLE "business_modules" (
    "business_id" TEXT NOT NULL,
    "module_key" TEXT NOT NULL,
    "enabled_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "enabled_by" TEXT,
    "disabled_at" TIMESTAMP(3),

    CONSTRAINT "business_modules_pkey" PRIMARY KEY ("business_id","module_key")
);

-- CreateTable
CREATE TABLE "customers" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "notes" TEXT,
    "user_id" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "erased_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "patients" (
    "id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT,
    "date_of_birth" TIMESTAMP(3),
    "is_self" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "patients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
-- Append-only. Current tooth state is a fold over these rows, never stored.
CREATE TABLE "tooth_events" (
    "id" TEXT NOT NULL,
    "patient_id" TEXT NOT NULL,
    "tooth_code" TEXT NOT NULL,
    "surfaces" TEXT[],
    "event_type" "ToothEventType" NOT NULL,
    "state" "ToothEventState" NOT NULL,
    "detail" JSONB,
    "notes" TEXT,
    "performed_at" TIMESTAMP(3) NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "staff_id" TEXT NOT NULL,
    "booking_id" TEXT,
    "superseded_by_id" TEXT,

    CONSTRAINT "tooth_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "business_modules_business_id_idx" ON "business_modules"("business_id");

-- CreateIndex
CREATE UNIQUE INDEX "customers_business_id_phone_key" ON "customers"("business_id", "phone");

-- CreateIndex
CREATE INDEX "customers_business_id_idx" ON "customers"("business_id");

-- CreateIndex
CREATE INDEX "customers_user_id_idx" ON "customers"("user_id");

-- CreateIndex
CREATE INDEX "patients_customer_id_idx" ON "patients"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "tooth_events_superseded_by_id_key" ON "tooth_events"("superseded_by_id");

-- CreateIndex
CREATE INDEX "tooth_events_patient_id_tooth_code_idx" ON "tooth_events"("patient_id", "tooth_code");

-- CreateIndex
CREATE INDEX "tooth_events_patient_id_recorded_at_idx" ON "tooth_events"("patient_id", "recorded_at");

-- CreateIndex
CREATE INDEX "bookings_customer_id_idx" ON "bookings"("customer_id");

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_modules" ADD CONSTRAINT "business_modules_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
-- RESTRICT, deliberately: a customer with clinical records must not be
-- hard-deletable, for the same reason bookings do not cascade. Erasure
-- anonymises in place → ADR-0011.
ALTER TABLE "patients" ADD CONSTRAINT "patients_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tooth_events" ADD CONSTRAINT "tooth_events_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tooth_events" ADD CONSTRAINT "tooth_events_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tooth_events" ADD CONSTRAINT "tooth_events_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tooth_events" ADD CONSTRAINT "tooth_events_superseded_by_id_fkey" FOREIGN KEY ("superseded_by_id") REFERENCES "tooth_events"("id") ON DELETE SET NULL ON UPDATE CASCADE;

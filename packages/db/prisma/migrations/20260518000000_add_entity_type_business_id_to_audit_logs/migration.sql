-- AlterTable: add entity_type and business_id columns to audit_logs
ALTER TABLE "audit_logs" ADD COLUMN "entity_type" TEXT;
ALTER TABLE "audit_logs" ADD COLUMN "business_id" TEXT;

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_idx" ON "audit_logs"("entity_type");
CREATE INDEX "audit_logs_business_id_idx" ON "audit_logs"("business_id");

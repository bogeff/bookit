-- AlterTable: make created_by nullable (system notifications have no human creator)
ALTER TABLE "admin_notifications" ALTER COLUMN "created_by" DROP NOT NULL;

-- AlterTable: add notification system columns
ALTER TABLE "admin_notifications" ADD COLUMN "source"           TEXT NOT NULL DEFAULT 'ADMIN';
ALTER TABLE "admin_notifications" ADD COLUMN "category"         TEXT NOT NULL DEFAULT 'ADMIN_MESSAGE';
ALTER TABLE "admin_notifications" ADD COLUMN "link"             TEXT;
ALTER TABLE "admin_notifications" ADD COLUMN "target_audience"  TEXT NOT NULL DEFAULT 'client';

-- CreateIndex
CREATE INDEX "admin_notifications_target_audience_idx"      ON "admin_notifications"("target_audience");
CREATE INDEX "admin_notifications_target_business_id_idx"   ON "admin_notifications"("target_business_id");

-- CreateTable: notification_reads
CREATE TABLE "notification_reads" (
    "notification_id"  TEXT        NOT NULL,
    "user_id"          TEXT        NOT NULL,
    "read_at"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_reads_pkey" PRIMARY KEY ("notification_id","user_id")
);

-- AddForeignKey
ALTER TABLE "notification_reads" ADD CONSTRAINT "notification_reads_notification_id_fkey"
    FOREIGN KEY ("notification_id") REFERENCES "admin_notifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_reads" ADD CONSTRAINT "notification_reads_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

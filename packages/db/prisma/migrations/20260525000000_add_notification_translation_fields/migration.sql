-- AlterTable: add i18n columns to admin_notifications
-- message_key holds the translation key for SYSTEM-generated notifications.
-- message_params holds interpolation params (e.g. business name, owner name).
-- The existing `message` column stays as the English fallback / admin-typed text.
ALTER TABLE "admin_notifications" ADD COLUMN "message_key"    TEXT;
ALTER TABLE "admin_notifications" ADD COLUMN "message_params" JSONB;

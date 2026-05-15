-- AlterTable: add subscription_model_id and trial_end_date to subscriptions
ALTER TABLE "subscriptions" ADD COLUMN "subscription_model_id" TEXT;
ALTER TABLE "subscriptions" ADD COLUMN "trial_end_date" TIMESTAMP(3);

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_subscription_model_id_fkey" FOREIGN KEY ("subscription_model_id") REFERENCES "subscription_models"("id") ON DELETE SET NULL ON UPDATE CASCADE;

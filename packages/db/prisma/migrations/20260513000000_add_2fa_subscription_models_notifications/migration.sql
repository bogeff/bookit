-- AlterTable: Add 2FA columns to users
ALTER TABLE "users" ADD COLUMN "two_factor_enabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN "two_factor_secret" TEXT;

-- CreateTable: subscription_models
CREATE TABLE "subscription_models" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "monthly_price" INTEGER NOT NULL,
    "discount" INTEGER NOT NULL DEFAULT 0,
    "trial_days" INTEGER NOT NULL DEFAULT 0,
    "expiry_date" TIMESTAMP(3),
    "features" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscription_models_pkey" PRIMARY KEY ("id")
);

-- CreateTable: admin_notifications
CREATE TABLE "admin_notifications" (
    "id" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "target_type" TEXT NOT NULL DEFAULT 'all',
    "target_business_id" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3),

    CONSTRAINT "admin_notifications_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "admin_notifications" ADD CONSTRAINT "admin_notifications_target_business_id_fkey" FOREIGN KEY ("target_business_id") REFERENCES "businesses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

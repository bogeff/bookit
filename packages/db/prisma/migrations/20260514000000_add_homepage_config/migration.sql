-- CreateTable
CREATE TABLE "homepage_config" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "show_pricing" BOOLEAN NOT NULL DEFAULT true,
    "show_search_and_businesses" BOOLEAN NOT NULL DEFAULT true,
    "max_businesses_shown" INTEGER NOT NULL DEFAULT 12,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "homepage_config_pkey" PRIMARY KEY ("id")
);

-- Seed the singleton row
INSERT INTO "homepage_config" ("id", "show_pricing", "show_search_and_businesses", "max_businesses_shown", "updated_at")
VALUES ('singleton', true, true, 12, CURRENT_TIMESTAMP);

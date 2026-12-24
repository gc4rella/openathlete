-- AlterEnum
ALTER TYPE "public"."token_type" ADD VALUE 'WATCH_PAIRING';

-- AlterTable
ALTER TABLE "athlete_settings" ADD COLUMN "live_coaching_consent_at" TIMESTAMP(3);

ALTER TYPE "public"."reservation_kind" ADD VALUE 'gift';--> statement-breakpoint
ALTER TABLE "localities" ALTER COLUMN "founder_quota_limit" SET DEFAULT 3;--> statement-breakpoint
ALTER TABLE "founder_reservations" ADD COLUMN "whatsapp_e164" text;--> statement-breakpoint
ALTER TABLE "founder_reservations" ADD COLUMN "dni_hash" text;--> statement-breakpoint
UPDATE "localities" SET "founder_quota_limit" = 0 WHERE "slug" IN ('jauregui', 'open-door', 'torres', 'pueblo-nuevo', 'carlos-keen', 'olivera', 'cortinez');--> statement-breakpoint
UPDATE "localities" SET "founder_quota_limit" = 3 WHERE "founder_quota_limit" > 3;

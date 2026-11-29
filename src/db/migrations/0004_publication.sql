CREATE TYPE "public"."identity_kind" AS ENUM('phone', 'dni', 'email');--> statement-breakpoint
CREATE TABLE "blocked_identities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "identity_kind" NOT NULL,
	"value" text NOT NULL,
	"reason" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "blocked_identities" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "listings" ALTER COLUMN "locality_id" DROP NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "blocked_identities_kind_value_unique" ON "blocked_identities" USING btree ("kind","value");--> statement-breakpoint
CREATE INDEX "listing_photos_pending_created_idx" ON "listing_photos" USING btree ("created_at") WHERE "listing_photos"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "listings_draft_updated_idx" ON "listings" USING btree ("updated_at") WHERE "listings"."status" = 'draft';--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_locality_required" CHECK ("listings"."status" = 'draft' OR "listings"."locality_id" IS NOT NULL);--> statement-breakpoint

-- Igual que en la 0002 y la 0003: la tabla nueva no se expone a los roles de la API pública.
DO $$
DECLARE
  api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON TABLE public.blocked_identities FROM %I', api_role);
    END IF;
  END LOOP;
END
$$;

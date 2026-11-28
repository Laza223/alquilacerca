CREATE TYPE "public"."adjustment_index" AS ENUM('ipc', 'icl', 'other', 'negotiable');--> statement-breakpoint
CREATE TYPE "public"."currency" AS ENUM('ARS', 'USD');--> statement-breakpoint
CREATE TYPE "public"."guarantee" AS ENUM('payslip', 'owner_guarantor', 'surety_insurance', 'negotiable');--> statement-breakpoint
CREATE TYPE "public"."listing_status" AS ENUM('draft', 'pending_review', 'pending_payment', 'active', 'paused', 'rented', 'expired', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."photo_status" AS ENUM('pending', 'ready');--> statement-breakpoint
CREATE TYPE "public"."property_type" AS ENUM('apartment', 'house', 'ph', 'room', 'shop', 'office');--> statement-breakpoint
CREATE TYPE "public"."rejection_reason" AS ENUM('broker', 'fake', 'duplicate', 'prohibited_content', 'other');--> statement-breakpoint
CREATE TYPE "public"."review_origin" AS ENUM('pre_payment', 'reports', 'edit');--> statement-breakpoint
CREATE SEQUENCE "public"."listing_code_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1001 CACHE 1;--> statement-breakpoint
CREATE TABLE "listing_daily_stats" (
	"listing_id" uuid NOT NULL,
	"date" date NOT NULL,
	"views" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listing_daily_stats_pkey" PRIMARY KEY("listing_id","date")
);
--> statement-breakpoint
ALTER TABLE "listing_daily_stats" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "listing_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"status" "photo_status" DEFAULT 'pending' NOT NULL,
	"position" smallint NOT NULL,
	"width" integer,
	"height" integer,
	"bytes" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listing_photos_storage_key_unique" UNIQUE("storage_key")
);
--> statement-breakpoint
ALTER TABLE "listing_photos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "listings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" bigint DEFAULT nextval('listing_code_seq') NOT NULL,
	"owner_id" text,
	"draft_token_hash" text,
	"status" "listing_status" DEFAULT 'draft' NOT NULL,
	"property_type" "property_type" NOT NULL,
	"locality_id" uuid NOT NULL,
	"neighborhood_id" uuid,
	"exact_point" "geo_point",
	"public_point" "geo_point",
	"show_exact_address" boolean DEFAULT false NOT NULL,
	"street_text" text,
	"title" text,
	"description" text,
	"price_amount" bigint,
	"price_currency" "currency" DEFAULT 'ARS' NOT NULL,
	"expenses_amount" bigint,
	"no_expenses" boolean DEFAULT false NOT NULL,
	"rooms" smallint,
	"bedrooms" smallint,
	"bathrooms" smallint,
	"area_m2" integer,
	"has_garage" boolean DEFAULT false NOT NULL,
	"has_outdoor" boolean DEFAULT false NOT NULL,
	"pets_allowed" boolean,
	"furnished" boolean,
	"guarantees" "guarantee"[] DEFAULT '{}'::guarantee[] NOT NULL,
	"available_from" date,
	"adjustment_months" smallint,
	"adjustment_index" "adjustment_index",
	"contract_months" smallint,
	"deposit_months" numeric(3, 1),
	"advance_months" smallint,
	"attributes" jsonb,
	"review_origin" "review_origin",
	"review_flags" jsonb,
	"review_started_at" timestamp with time zone,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"rejection_reason" "rejection_reason",
	"rejection_note" text,
	"published_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"paused_at" timestamp with time zone,
	"rented_at" timestamp with time zone,
	"featured_until" timestamp with time zone,
	"last_checkin_at" timestamp with time zone,
	"og_image_key" text,
	"og_image_version" integer DEFAULT 0 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listings_active_complete" CHECK ("listings"."status" <> 'active' OR ("listings"."owner_id" IS NOT NULL AND "listings"."published_at" IS NOT NULL AND "listings"."expires_at" IS NOT NULL AND "listings"."public_point" IS NOT NULL AND "listings"."title" IS NOT NULL AND "listings"."price_amount" IS NOT NULL)),
	CONSTRAINT "listings_price_positive" CHECK ("listings"."price_amount" IS NULL OR "listings"."price_amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "listings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "listing_daily_stats" ADD CONSTRAINT "listing_daily_stats_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_photos" ADD CONSTRAINT "listing_photos_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_locality_id_localities_id_fk" FOREIGN KEY ("locality_id") REFERENCES "public"."localities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_neighborhood_id_neighborhoods_id_fk" FOREIGN KEY ("neighborhood_id") REFERENCES "public"."neighborhoods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "listing_photos_listing_position_idx" ON "listing_photos" USING btree ("listing_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "listings_code_unique" ON "listings" USING btree ("code");--> statement-breakpoint
CREATE INDEX "listings_locality_status_expires_idx" ON "listings" USING btree ("locality_id","status","expires_at");--> statement-breakpoint
CREATE INDEX "listings_neighborhood_status_expires_idx" ON "listings" USING btree ("neighborhood_id","status","expires_at");--> statement-breakpoint
CREATE INDEX "listings_owner_idx" ON "listings" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "listings_public_point_gist_idx" ON "listings" USING gist ("public_point");--> statement-breakpoint
ALTER TABLE "neighborhoods" ADD CONSTRAINT "neighborhoods_slug_not_reserved" CHECK ("neighborhoods"."slug" NOT IN ('departamentos', 'casas', 'ph', 'habitaciones', 'locales', 'oficinas'));--> statement-breakpoint
ALTER SEQUENCE "public"."listing_code_seq" OWNED BY "public"."listings"."code";--> statement-breakpoint

-- Igual que en la 0002: las tablas nuevas tampoco se exponen a los roles de la API pública.
DO $$
DECLARE
  api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON TABLE public.listings, public.listing_photos, public.listing_daily_stats FROM %I', api_role);
      EXECUTE format('REVOKE ALL ON SEQUENCE public.listing_code_seq FROM %I', api_role);
    END IF;
  END LOOP;
END
$$;

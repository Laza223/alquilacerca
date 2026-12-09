CREATE TYPE "public"."order_kind" AS ENUM('publication', 'renewal', 'featured');--> statement-breakpoint
CREATE TYPE "public"."order_status" AS ENUM('pending', 'paid', 'expired', 'cancelled', 'refunded');--> statement-breakpoint
CREATE TYPE "public"."refund_reason" AS ENUM('withdrawal', 'not_attributable', 'duplicate');--> statement-breakpoint
CREATE TYPE "public"."reservation_kind" AS ENUM('checkout', 'review_hold');--> statement-breakpoint
CREATE TYPE "public"."withdrawal_status" AS ENUM('received', 'approved', 'rejected', 'refunded');--> statement-breakpoint
CREATE TABLE "declarations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"listing_id" uuid NOT NULL,
	"text_version" text NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"dni_encrypted" text NOT NULL,
	"accepted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_hash" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "declarations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "featured_packs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"days" integer NOT NULL,
	"price" integer,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "featured_packs_days_unique" UNIQUE("days"),
	CONSTRAINT "featured_packs_days_positive" CHECK ("featured_packs"."days" > 0),
	CONSTRAINT "featured_packs_price_positive" CHECK ("featured_packs"."price" IS NULL OR "featured_packs"."price" > 0)
);
--> statement-breakpoint
ALTER TABLE "featured_packs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "founder_reservations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"locality_id" uuid NOT NULL,
	"listing_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"kind" "reservation_kind" NOT NULL,
	"order_id" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "founder_reservations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"listing_id" uuid NOT NULL,
	"kind" "order_kind" NOT NULL,
	"plan_id" uuid,
	"featured_pack_id" uuid,
	"locality_id" uuid NOT NULL,
	"list_price" integer NOT NULL,
	"amount" integer NOT NULL,
	"days" integer NOT NULL,
	"included_featured_days" integer,
	"is_founder" boolean DEFAULT false NOT NULL,
	"status" "order_status" DEFAULT 'pending' NOT NULL,
	"mp_preference_id" text,
	"checkout_url" text,
	"mp_payment_id" text,
	"checkout_expires_at" timestamp with time zone NOT NULL,
	"paid_at" timestamp with time zone,
	"refunded_at" timestamp with time zone,
	"refund_amount" integer,
	"refund_reason" "refund_reason",
	"declaration_id" uuid,
	"invoiced_at" timestamp with time zone,
	"invoice_number" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_mp_payment_id_unique" UNIQUE("mp_payment_id"),
	CONSTRAINT "orders_amount_valid" CHECK ("orders"."amount" > 0 AND "orders"."amount" <= "orders"."list_price"),
	CONSTRAINT "orders_days_positive" CHECK ("orders"."days" > 0),
	CONSTRAINT "orders_founder_publication" CHECK (NOT "orders"."is_founder" OR "orders"."kind" = 'publication'),
	CONSTRAINT "orders_product_matches_kind" CHECK (("orders"."kind" = 'featured') = ("orders"."featured_pack_id" IS NOT NULL) AND ("orders"."kind" = 'featured') = ("orders"."plan_id" IS NULL)),
	CONSTRAINT "orders_paid_has_payment" CHECK ("orders"."status" NOT IN ('paid', 'refunded') OR ("orders"."mp_payment_id" IS NOT NULL AND "orders"."paid_at" IS NOT NULL)),
	CONSTRAINT "orders_publication_declared" CHECK ("orders"."kind" <> 'publication' OR "orders"."declaration_id" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "orders" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "payment_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_key" text NOT NULL,
	"payment_id" text,
	"payload" jsonb,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	"outcome" text,
	CONSTRAINT "payment_events_event_key_unique" UNIQUE("event_key")
);
--> statement-breakpoint
ALTER TABLE "payment_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "plan_prices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_id" uuid NOT NULL,
	"locality_id" uuid,
	"list_price" integer NOT NULL,
	"founder_price" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plan_prices_plan_locality_unique" UNIQUE NULLS NOT DISTINCT("plan_id","locality_id"),
	CONSTRAINT "plan_prices_valid" CHECK ("plan_prices"."list_price" > 0 AND "plan_prices"."founder_price" > 0 AND "plan_prices"."founder_price" <= "plan_prices"."list_price")
);
--> statement-breakpoint
ALTER TABLE "plan_prices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"duration_days" integer NOT NULL,
	"included_featured_days" integer,
	"is_most_popular" boolean DEFAULT false NOT NULL,
	"position" smallint NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plans_code_unique" UNIQUE("code"),
	CONSTRAINT "plans_duration_positive" CHECK ("plans"."duration_days" > 0),
	CONSTRAINT "plans_featured_days_valid" CHECK ("plans"."included_featured_days" IS NULL OR "plans"."included_featured_days" >= 0)
);
--> statement-breakpoint
ALTER TABLE "plans" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "withdrawal_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"full_name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"reference_text" text NOT NULL,
	"comment" text,
	"order_id" uuid,
	"status" "withdrawal_status" DEFAULT 'received' NOT NULL,
	"resolved_by" text,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "withdrawal_requests_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "withdrawal_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "declarations" ADD CONSTRAINT "declarations_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "declarations" ADD CONSTRAINT "declarations_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "founder_reservations" ADD CONSTRAINT "founder_reservations_locality_id_localities_id_fk" FOREIGN KEY ("locality_id") REFERENCES "public"."localities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "founder_reservations" ADD CONSTRAINT "founder_reservations_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "founder_reservations" ADD CONSTRAINT "founder_reservations_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "founder_reservations" ADD CONSTRAINT "founder_reservations_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_featured_pack_id_featured_packs_id_fk" FOREIGN KEY ("featured_pack_id") REFERENCES "public"."featured_packs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_locality_id_localities_id_fk" FOREIGN KEY ("locality_id") REFERENCES "public"."localities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_declaration_id_declarations_id_fk" FOREIGN KEY ("declaration_id") REFERENCES "public"."declarations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_prices" ADD CONSTRAINT "plan_prices_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_prices" ADD CONSTRAINT "plan_prices_locality_id_localities_id_fk" FOREIGN KEY ("locality_id") REFERENCES "public"."localities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "withdrawal_requests" ADD CONSTRAINT "withdrawal_requests_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "declarations_listing_idx" ON "declarations" USING btree ("listing_id");--> statement-breakpoint
CREATE UNIQUE INDEX "founder_reservations_one_open_unique" ON "founder_reservations" USING btree ("listing_id") WHERE "founder_reservations"."consumed_at" IS NULL;--> statement-breakpoint
CREATE INDEX "founder_reservations_locality_open_idx" ON "founder_reservations" USING btree ("locality_id","expires_at") WHERE "founder_reservations"."consumed_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "orders_one_pending_plan_unique" ON "orders" USING btree ("listing_id") WHERE "orders"."status" = 'pending' AND "orders"."kind" IN ('publication', 'renewal');--> statement-breakpoint
CREATE UNIQUE INDEX "orders_one_pending_featured_unique" ON "orders" USING btree ("listing_id") WHERE "orders"."status" = 'pending' AND "orders"."kind" = 'featured';--> statement-breakpoint
CREATE INDEX "orders_status_created_idx" ON "orders" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "orders_founder_paid_idx" ON "orders" USING btree ("locality_id") WHERE "orders"."kind" = 'publication' AND "orders"."is_founder" AND "orders"."status" = 'paid';--> statement-breakpoint
CREATE INDEX "orders_listing_idx" ON "orders" USING btree ("listing_id");--> statement-breakpoint
CREATE INDEX "orders_user_idx" ON "orders" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "payment_events_payment_idx" ON "payment_events" USING btree ("payment_id");--> statement-breakpoint
CREATE INDEX "withdrawal_requests_status_idx" ON "withdrawal_requests" USING btree ("status","created_at");
-- Igual que en las migraciones anteriores: las tablas nuevas no se exponen a los roles de la API pública.
DO $$
DECLARE
  api_role text;
  table_name text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      FOREACH table_name IN ARRAY ARRAY['plans', 'plan_prices', 'featured_packs', 'declarations', 'orders', 'founder_reservations', 'payment_events', 'withdrawal_requests'] LOOP
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', table_name, api_role);
      END LOOP;
    END IF;
  END LOOP;
END
$$;

-- Los cobros pasan a la API de Orders de Mercado Pago: lo que se guarda es el id de la orden
-- (`ORD…`) y los avisos informan órdenes. No había cobros reales hechos con la API anterior.
ALTER TABLE "orders" RENAME COLUMN "mp_preference_id" TO "mp_order_id";--> statement-breakpoint
ALTER TABLE "payment_events" RENAME COLUMN "payment_id" TO "mp_order_id";--> statement-breakpoint
ALTER INDEX "payment_events_payment_idx" RENAME TO "payment_events_mp_order_idx";

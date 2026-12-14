import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { createdAt, id, updatedAt } from "./columns";
import { orderKind, orderStatus, refundReason, reservationKind, withdrawalStatus } from "./enums";
import { localities } from "./geo";
import { listings } from "./listings";

/**
 * Cobros (ver docs/designs/datos.md, "Precios" y "Cobros", y docs/designs/pagos.md).
 * Plata en enteros de pesos. Las órdenes, declaraciones y reservas apuntan a los avisos sin
 * borrado en cascada: el historial de cobros sobrevive aunque el aviso se dé de baja.
 */

/** Planes `m1`, `m2` y `m3`. */
export const plans = pgTable(
  "plans",
  {
    id: id(),
    code: text("code").notNull().unique(),
    durationDays: integer("duration_days").notNull(),
    /** Nulo: toda la vigencia. 0: sin destacado. */
    includedFeaturedDays: integer("included_featured_days"),
    isMostPopular: boolean("is_most_popular").notNull().default(false),
    position: smallint("position").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("plans_duration_positive", sql`${t.durationDays} > 0`),
    check(
      "plans_featured_days_valid",
      sql`${t.includedFeaturedDays} IS NULL OR ${t.includedFeaturedDays} >= 0`,
    ),
  ],
).enableRLS();

/** Precio de un plan en una localidad. `locality_id` nulo es el precio por defecto. */
export const planPrices = pgTable(
  "plan_prices",
  {
    id: id(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "cascade" }),
    localityId: uuid("locality_id").references(() => localities.id, { onDelete: "cascade" }),
    listPrice: integer("list_price").notNull(),
    founderPrice: integer("founder_price").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("plan_prices_plan_locality_unique").on(t.planId, t.localityId).nullsNotDistinct(),
    check(
      "plan_prices_valid",
      sql`${t.listPrice} > 0 AND ${t.founderPrice} > 0 AND ${t.founderPrice} <= ${t.listPrice}`,
    ),
  ],
).enableRLS();

/** Paquetes de días destacados. Sin precio no se venden. */
export const featuredPacks = pgTable(
  "featured_packs",
  {
    id: id(),
    days: integer("days").notNull().unique(),
    price: integer("price"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("featured_packs_days_positive", sql`${t.days} > 0`),
    check("featured_packs_price_positive", sql`${t.price} IS NULL OR ${t.price} > 0`),
  ],
).enableRLS();

/** Declaración jurada aceptada antes de pagar una publicación. */
export const declarations = pgTable(
  "declarations",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id),
    textVersion: text("text_version").notNull(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    dniEncrypted: text("dni_encrypted").notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }).notNull().defaultNow(),
    ipHash: text("ip_hash"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
  },
  (t) => [index("declarations_listing_idx").on(t.listingId)],
).enableRLS();

/**
 * Un intento de cobro. Guarda el precio como estaba al crearla. Su `id` viaja a Mercado Pago
 * como referencia externa.
 */
export const orders = pgTable(
  "orders",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id),
    kind: orderKind("kind").notNull(),
    planId: uuid("plan_id").references(() => plans.id),
    featuredPackId: uuid("featured_pack_id").references(() => featuredPacks.id),
    localityId: uuid("locality_id")
      .notNull()
      .references(() => localities.id),
    listPrice: integer("list_price").notNull(),
    amount: integer("amount").notNull(),
    /** Días que compra la orden, congelados como el precio. */
    days: integer("days").notNull(),
    /** Días de destacado incluidos en el plan al crear la orden (nulo: toda la vigencia). */
    includedFeaturedDays: integer("included_featured_days"),
    isFounder: boolean("is_founder").notNull().default(false),
    status: orderStatus("status").notNull().default("pending"),
    /** Orden de Mercado Pago (`ORD…`). */
    mpOrderId: text("mp_order_id"),
    checkoutUrl: text("checkout_url"),
    mpPaymentId: text("mp_payment_id").unique("orders_mp_payment_id_unique"),
    checkoutExpiresAt: timestamp("checkout_expires_at", { withTimezone: true }).notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    refundAmount: integer("refund_amount"),
    refundReason: refundReason("refund_reason"),
    declarationId: uuid("declaration_id").references(() => declarations.id),
    invoicedAt: timestamp("invoiced_at", { withTimezone: true }),
    invoiceNumber: text("invoice_number"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // Una sola orden pendiente de plan por aviso (publicación o renovación).
    uniqueIndex("orders_one_pending_plan_unique")
      .on(t.listingId)
      .where(sql`${t.status} = 'pending' AND ${t.kind} IN ('publication', 'renewal')`),
    // Y una sola de destacado.
    uniqueIndex("orders_one_pending_featured_unique")
      .on(t.listingId)
      .where(sql`${t.status} = 'pending' AND ${t.kind} = 'featured'`),
    index("orders_status_created_idx").on(t.status, t.createdAt),
    index("orders_founder_paid_idx")
      .on(t.localityId)
      .where(sql`${t.kind} = 'publication' AND ${t.isFounder} AND ${t.status} = 'paid'`),
    index("orders_listing_idx").on(t.listingId),
    index("orders_user_idx").on(t.userId),
    check("orders_amount_valid", sql`${t.amount} > 0 AND ${t.amount} <= ${t.listPrice}`),
    check("orders_days_positive", sql`${t.days} > 0`),
    check("orders_founder_publication", sql`NOT ${t.isFounder} OR ${t.kind} = 'publication'`),
    check(
      "orders_product_matches_kind",
      sql`(${t.kind} = 'featured') = (${t.featuredPackId} IS NOT NULL) AND (${t.kind} = 'featured') = (${t.planId} IS NULL)`,
    ),
    check(
      "orders_paid_has_payment",
      sql`${t.status} NOT IN ('paid', 'refunded') OR (${t.mpPaymentId} IS NOT NULL AND ${t.paidAt} IS NOT NULL)`,
    ),
    check(
      "orders_publication_declared",
      sql`${t.kind} <> 'publication' OR ${t.declarationId} IS NOT NULL`,
    ),
  ],
).enableRLS();

/**
 * Reserva de un cupo fundador. Está viva si `consumed_at` es nulo y `expires_at` es futuro:
 * una reserva vencida deja de contar sola, sin tareas.
 */
export const founderReservations = pgTable(
  "founder_reservations",
  {
    id: id(),
    localityId: uuid("locality_id")
      .notNull()
      .references(() => localities.id),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: reservationKind("kind").notNull(),
    orderId: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    /** En `gift`: teléfono y huella del DNI con los que se tomó, aunque después cambien. */
    whatsappE164: text("whatsapp_e164"),
    dniHash: text("dni_hash"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // Una sola reserva abierta por aviso. La vencida se borra dentro del bloqueo antes de crear otra.
    uniqueIndex("founder_reservations_one_open_unique")
      .on(t.listingId)
      .where(sql`${t.consumedAt} IS NULL`),
    index("founder_reservations_locality_open_idx")
      .on(t.localityId, t.expiresAt)
      .where(sql`${t.consumedAt} IS NULL`),
  ],
).enableRLS();

/**
 * Avisos de Mercado Pago con firma válida, tal como llegan. Los de firma inválida no se guardan
 * (D-80).
 */
export const paymentEvents = pgTable(
  "payment_events",
  {
    id: id(),
    eventKey: text("event_key").notNull().unique(),
    /** Orden de Mercado Pago que informa el aviso (`ORD…`). */
    mpOrderId: text("mp_order_id"),
    payload: jsonb("payload"),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    outcome: text("outcome"),
  },
  (t) => [index("payment_events_mp_order_idx").on(t.mpOrderId)],
).enableRLS();

/** Pedidos de arrepentimiento. No piden sesión. */
export const withdrawalRequests = pgTable(
  "withdrawal_requests",
  {
    id: id(),
    code: text("code").notNull().unique(),
    fullName: text("full_name").notNull(),
    email: text("email").notNull(),
    phone: text("phone"),
    referenceText: text("reference_text").notNull(),
    comment: text("comment"),
    orderId: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
    status: withdrawalStatus("status").notNull().default("received"),
    resolvedBy: text("resolved_by"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("withdrawal_requests_status_idx").on(t.status, t.createdAt)],
).enableRLS();

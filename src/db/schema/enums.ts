import { pgEnum } from "drizzle-orm/pg-core";

export const localityStatus = pgEnum("locality_status", ["inactive", "active"]);

export const userRole = pgEnum("user_role", ["user", "admin"]);

export const tokenAction = pgEnum("token_action", [
  "rented_yes",
  "rented_no",
  "resume_draft",
  "unsubscribe_alert",
]);

/** Estados de un aviso (ver docs/designs/datos.md, "listing_status"). */
export const listingStatus = pgEnum("listing_status", [
  "draft",
  "pending_review",
  "pending_payment",
  "active",
  "paused",
  "rented",
  "expired",
  "rejected",
]);

/** Mismos valores que `PROPERTY_TYPE_SLUGS` en `src/lib/slugs.ts`. */
export const propertyType = pgEnum("property_type", [
  "apartment",
  "house",
  "ph",
  "room",
  "shop",
  "office",
]);

export const currency = pgEnum("currency", ["ARS", "USD"]);

export const guarantee = pgEnum("guarantee", [
  "payslip",
  "owner_guarantor",
  "surety_insurance",
  "negotiable",
]);

export const adjustmentIndex = pgEnum("adjustment_index", ["ipc", "icl", "other", "negotiable"]);

export const reviewOrigin = pgEnum("review_origin", ["pre_payment", "reports", "edit"]);

export const rejectionReason = pgEnum("rejection_reason", [
  "broker",
  "fake",
  "duplicate",
  "prohibited_content",
  "other",
]);

export const photoStatus = pgEnum("photo_status", ["pending", "ready"]);

/** Qué identifica una fila de `blocked_identities`. */
export const identityKind = pgEnum("identity_kind", ["phone", "dni", "email"]);

/** Motivos de un reporte (ver docs/designs/moderacion-y-privacidad.md, "Reportes"). */
export const reportReason = pgEnum("report_reason", [
  "broker",
  "charges_commission",
  "scam",
  "already_rented",
  "wrong_info",
  "other",
]);

export const reportStatus = pgEnum("report_status", ["open", "upheld", "dismissed"]);

/** Frecuencia de una búsqueda guardada: apenas entra un aviso o un resumen diario. */
export const alertFrequency = pgEnum("alert_frequency", ["instant", "daily"]);

/** Qué compra una orden (ver docs/designs/pagos.md, "Qué se cobra"). */
export const orderKind = pgEnum("order_kind", ["publication", "renewal", "featured"]);

/** Estados de una orden. La máquina de estados está en `src/modules/payments/order-state.ts`. */
export const orderStatus = pgEnum("order_status", [
  "pending",
  "paid",
  "expired",
  "cancelled",
  "refunded",
]);

/**
 * `gift`: publicación de regalo de estreno usada. `checkout` y `review_hold` son del descuento
 * anterior y ya no se crean.
 */
export const reservationKind = pgEnum("reservation_kind", ["checkout", "review_hold", "gift"]);

/** Motivo de una devolución. Lo completa admin. */
export const refundReason = pgEnum("refund_reason", [
  "withdrawal",
  "not_attributable",
  "duplicate",
]);

/** Estados de un pedido de arrepentimiento. */
export const withdrawalStatus = pgEnum("withdrawal_status", [
  "received",
  "approved",
  "rejected",
  "refunded",
]);

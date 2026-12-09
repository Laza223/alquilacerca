/**
 * Estados, orígenes y motivos en palabras simples, para el panel de admin. Sin dependencias del
 * servidor: lo usan también los componentes del navegador.
 */
import type { ListingStatus } from "@/modules/listings/state";

export const LISTING_STATUS_LABELS: Record<ListingStatus, string> = {
  draft: "Borrador",
  pending_review: "En revisión",
  pending_payment: "Falta pagar",
  active: "Publicado",
  paused: "Pausado",
  rented: "Alquilado",
  expired: "Vencido",
  rejected: "Dado de baja",
};

/** Color de la etiqueta de cada estado (DESIGN.md: gris, petróleo o rojo). */
export const LISTING_STATUS_TONE: Record<ListingStatus, "neutral" | "published" | "removed"> = {
  draft: "neutral",
  pending_review: "neutral",
  pending_payment: "neutral",
  active: "published",
  paused: "neutral",
  rented: "neutral",
  expired: "neutral",
  rejected: "removed",
};

export const REVIEW_ORIGINS = ["pre_payment", "reports", "edit"] as const;
export type ReviewOrigin = (typeof REVIEW_ORIGINS)[number];

/** `null` es una revisión que abrió admin a mano ("Ocultar y revisar"). */
export function reviewOriginLabel(origin: ReviewOrigin | null): string {
  switch (origin) {
    case "pre_payment":
      return "Antes de pagar";
    case "reports":
      return "Reportes";
    case "edit":
      return "Edición";
    default:
      return "Revisión manual";
  }
}

export const REJECTION_REASONS = [
  "broker",
  "fake",
  "duplicate",
  "prohibited_content",
  "other",
] as const;
export type RejectionReason = (typeof REJECTION_REASONS)[number];

/** Cómo lo lee admin. */
export const REJECTION_REASON_LABELS: Record<RejectionReason, string> = {
  broker: "Inmobiliaria o intermediario",
  fake: "Aviso falso o estafa",
  duplicate: "Duplicado o reciclado",
  prohibited_content: "Contenido no permitido",
  other: "Otro motivo",
};

export const ORDER_STATUS_LABELS = {
  pending: "Pendiente",
  paid: "Pagada",
  expired: "Vencida",
  cancelled: "Cancelada",
  refunded: "Devuelta",
} as const;

export const ORDER_KIND_LABELS = {
  publication: "Publicación",
  renewal: "Renovación",
  featured: "Destacado",
} as const;

export const REFUND_REASONS = ["withdrawal", "not_attributable", "duplicate"] as const;
export type RefundReason = (typeof REFUND_REASONS)[number];

export const REFUND_REASON_LABELS: Record<RefundReason, string> = {
  withdrawal: "Arrepentimiento",
  not_attributable: "Baja que no es culpa del dueño",
  duplicate: "Pago duplicado o que no se pudo aplicar",
};

export const WITHDRAWAL_STATUS_LABELS = {
  received: "Recibido",
  approved: "Aprobado",
  rejected: "Rechazado",
  refunded: "Devuelto",
} as const;

export const IDENTITY_KIND_LABELS = {
  phone: "Teléfono",
  dni: "DNI",
  email: "Email",
} as const;

export const REPORT_STATUS_LABELS = {
  open: "Abierto",
  upheld: "Confirmado",
  dismissed: "Descartado",
} as const;

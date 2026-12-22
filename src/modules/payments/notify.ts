/**
 * Emails de pagos: confirmación al dueño y avisos a admin. Se mandan después de confirmar la
 * transacción; un fallo acá no deshace nada. Todos usan `sendEmailOnce`, así aplicar el mismo pago
 * dos veces (aviso de pago y conciliación) no duplica emails.
 */
import { eq } from "drizzle-orm";
import { createElement } from "react";
import type { Executor } from "@/db/client";
import { listings, localities, neighborhoods, user } from "@/db/schema";
import { AdminPaymentIssueEmail, adminPaymentIssueSubject } from "@/emails/admin-payment-issue";
import { FeaturedActivatedEmail, FEATURED_ACTIVATED_SUBJECT } from "@/emails/featured-activated";
import { ListingPublishedEmail, LISTING_PUBLISHED_SUBJECT } from "@/emails/listing-published";
import { ListingRenewedEmail, LISTING_RENEWED_SUBJECT } from "@/emails/listing-renewed";
import { formatDateLong } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { normalizeEmail } from "@/lib/hash";
import { buildListingPath } from "@/modules/listings/paths";
import type { NotificationDeps } from "@/modules/notifications/deps";
import { sendEmailOnce } from "@/modules/notifications/send-email";

/** `email_log.entity_id` es un uuid: los avisos sin orden usan este. */
const NO_ENTITY = "00000000-0000-0000-0000-000000000000";

export type ListingSummary = {
  id: string;
  code: number;
  title: string;
  path: string;
  ownerEmail: string | null;
  status: string;
  expiresAt: Date | null;
  featuredUntil: Date | null;
};

export async function loadListingSummary(
  db: Executor,
  listingId: string,
): Promise<ListingSummary | null> {
  const [row] = await db
    .select({
      id: listings.id,
      code: listings.code,
      title: listings.title,
      propertyType: listings.propertyType,
      rooms: listings.rooms,
      status: listings.status,
      expiresAt: listings.expiresAt,
      featuredUntil: listings.featuredUntil,
      localityName: localities.name,
      neighborhoodName: neighborhoods.name,
      ownerEmail: user.email,
    })
    .from(listings)
    .leftJoin(localities, eq(localities.id, listings.localityId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, listings.neighborhoodId))
    .leftJoin(user, eq(user.id, listings.ownerId))
    .where(eq(listings.id, listingId));
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    title: row.title ?? "Tu publicación",
    path: buildListingPath({
      code: row.code,
      propertyType: row.propertyType,
      rooms: row.rooms,
      localityName: row.localityName ?? "",
      neighborhoodName: row.neighborhoodName,
    }),
    ownerEmail: row.ownerEmail,
    status: row.status,
    expiresAt: row.expiresAt,
    featuredUntil: row.featuredUntil,
  };
}

export async function sendListingPublished(
  deps: NotificationDeps,
  /** Sin `orderId`: publicación de regalo de estreno. */
  input: { orderId: string | null; listingId: string },
): Promise<void> {
  const summary = await loadListingSummary(deps.db, input.listingId);
  if (!summary?.ownerEmail || !summary.expiresAt) return;
  await sendEmailOnce(deps.db, deps.transport, {
    template: "listing_published",
    to: summary.ownerEmail,
    subject: LISTING_PUBLISHED_SUBJECT,
    react: createElement(ListingPublishedEmail, {
      siteUrl: deps.siteUrl,
      title: summary.title,
      code: summary.code,
      path: summary.path,
      panelPath: `/mi-cuenta/avisos/${summary.id}`,
      expiresOn: formatDateLong(summary.expiresAt, { withYear: true }),
      gift: input.orderId === null,
    }),
    entityId: summary.id,
    occurrenceKey: input.orderId ? `order:${input.orderId}` : "gift",
  });
}

/** Email al dueño por una renovación aprobada (`listing_renewed`), una vez por orden. */
export async function sendListingRenewed(
  deps: NotificationDeps,
  input: { orderId: string; listingId: string },
  now: Date = new Date(),
): Promise<void> {
  const summary = await loadListingSummary(deps.db, input.listingId);
  if (!summary?.ownerEmail || !summary.expiresAt) return;
  await sendEmailOnce(deps.db, deps.transport, {
    template: "listing_renewed",
    to: summary.ownerEmail,
    subject: LISTING_RENEWED_SUBJECT,
    react: createElement(ListingRenewedEmail, {
      siteUrl: deps.siteUrl,
      title: summary.title,
      code: summary.code,
      panelPath: `/mi-cuenta/avisos/${summary.id}`,
      expiresOn: formatDateLong(summary.expiresAt, { withYear: true }),
      visible: summary.status === "active" && summary.expiresAt > now,
    }),
    entityId: summary.id,
    occurrenceKey: `order:${input.orderId}`,
  });
}

/** Email al dueño por días destacados aprobados (`featured_activated`), una vez por orden. */
export async function sendFeaturedActivated(
  deps: NotificationDeps,
  input: { orderId: string; listingId: string },
): Promise<void> {
  const summary = await loadListingSummary(deps.db, input.listingId);
  if (!summary?.ownerEmail || !summary.featuredUntil) return;
  await sendEmailOnce(deps.db, deps.transport, {
    template: "featured_activated",
    to: summary.ownerEmail,
    subject: FEATURED_ACTIVATED_SUBJECT,
    react: createElement(FeaturedActivatedEmail, {
      siteUrl: deps.siteUrl,
      title: summary.title,
      code: summary.code,
      path: summary.path,
      featuredUntilOn: formatDateLong(summary.featuredUntil, { withYear: true }),
    }),
    entityId: summary.id,
    occurrenceKey: `order:${input.orderId}`,
  });
}

/** Casos que se registran y se avisan a admin (ver "Casos que no son el camino feliz"). */
export type PaymentIssueCode =
  | "order_not_found"
  | "amount_mismatch"
  | "duplicate_payment"
  | "paid_listing_already_published"
  | "paid_listing_unavailable"
  | "paid_account_suspended"
  | "unexpected_status"
  | "chargeback"
  | "order_unverifiable"
  | "no_prices";

export type PaymentIssue = {
  code: PaymentIssueCode;
  paymentId: string | null;
  orderId: string | null;
  listingId: string | null;
  details: string[];
};

const ISSUE_TEXT: Record<PaymentIssueCode, { summary: string; action: string }> = {
  order_not_found: {
    summary: "Llegó un pago aprobado que no corresponde a ninguna orden",
    action: "Buscá el pago en Mercado Pago y, si corresponde, devolvelo.",
  },
  amount_mismatch: {
    summary: "El monto pagado no coincide con la orden",
    action: "El aviso no se publicó. Revisá el pago y devolvelo desde Mercado Pago.",
  },
  duplicate_payment: {
    summary: "Llegó un segundo pago para una orden que ya estaba paga",
    action: "Devolvé este pago desde Mercado Pago (motivo: duplicado).",
  },
  paid_listing_already_published: {
    summary: "Se pagó un aviso que ya estaba publicado con otra orden",
    action:
      "La orden quedó paga pero no cambió la vigencia. Devolvé este pago desde Mercado Pago (motivo: duplicado).",
  },
  paid_listing_unavailable: {
    summary: "Se pagó un aviso que fue rechazado o dado de baja",
    action: "El aviso no se publicó. Devolvé el pago desde Mercado Pago.",
  },
  paid_account_suspended: {
    summary: "Pagó una cuenta suspendida, con un link de pago que tenía abierto",
    action:
      "La orden quedó paga pero el aviso no cambió (ni se publicó ni se extendió). Devolvé el pago desde Mercado Pago.",
  },
  unexpected_status: {
    summary: "Un pago quedó en un estado que el sistema no sabe aplicar",
    action:
      "No se activó ni se cambió nada. Puede ser un cobro pendiente, un estado nuevo o una devolución sin monto informado: revisalo en Mercado Pago.",
  },
  chargeback: {
    summary: "Hubo un contracargo sobre un pago",
    action:
      "La orden quedó devuelta y el aviso perdió la vigencia que había comprado (toda si era la publicación). Revisá el caso en Mercado Pago.",
  },
  order_unverifiable: {
    summary: "No se pudo confirmar si una orden se pagó",
    action:
      "La orden sigue pendiente y no se activó nada. Revisá en Mercado Pago si se cobró; si pasa con varias, revisá las credenciales.",
  },
  no_prices: {
    summary: "Un dueño quiso pagar en una localidad sin precios cargados",
    action: "Cargá los precios de esa localidad (o el precio por defecto) para que pueda publicar.",
  },
};

export function describeAmount(cents: number): string {
  return Number.isInteger(cents / 100)
    ? formatMoney(cents / 100)
    : `${formatMoney(Math.trunc(cents / 100))},${String(Math.abs(cents % 100)).padStart(2, "0")}`;
}

/**
 * Manda el aviso a cada admin, una sola vez por (caso, pago o clave, admin). La fila de
 * `audit_log` ya quedó escrita dentro de la transacción que detectó el caso.
 */
export async function notifyPaymentIssue(
  deps: NotificationDeps,
  issue: PaymentIssue,
  occurrence: string,
): Promise<void> {
  const text = ISSUE_TEXT[issue.code];
  const summary = issue.listingId ? await loadListingSummary(deps.db, issue.listingId) : null;
  for (const admin of deps.adminEmails) {
    try {
      await sendEmailOnce(deps.db, deps.transport, {
        template: "admin_payment_issue",
        to: admin,
        subject: adminPaymentIssueSubject(text.summary),
        react: createElement(AdminPaymentIssueEmail, {
          siteUrl: deps.siteUrl,
          summary: text.summary,
          action: text.action,
          paymentId: issue.paymentId,
          orderId: issue.orderId,
          listingCode: summary?.code ?? null,
          details: issue.details,
        }),
        entityId: issue.orderId ?? issue.listingId ?? NO_ENTITY,
        occurrenceKey: `${issue.code}:${occurrence}:${normalizeEmail(admin)}`,
      });
    } catch (error) {
      console.error("No se pudo avisar a admin de un pago", error);
    }
  }
}

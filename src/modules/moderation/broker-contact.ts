/**
 * "Me contactó una inmobiliaria" (P-51, M5 tarea 12). El dueño avisa desde su panel; queda en el
 * registro con los contactos recientes del aviso, para que admin vea quién escribió y pueda
 * suspender la cuenta (moderacion-y-privacidad.md, "Anti-inmobiliaria").
 */
import { and, desc, eq, isNull } from "drizzle-orm";
import { createElement } from "react";
import { leads, listings, localities } from "@/db/schema";
import { AdminReviewNeededEmail, adminReviewNeededSubject } from "@/emails/admin-review-needed";
import { dayKey } from "@/lib/dates";
import { recordAudit } from "@/modules/audit/log";
import type { NotificationDeps } from "@/modules/notifications/deps";
import { sendEmailOnce } from "@/modules/notifications/send-email";

/** Cuántos contactos quedan anotados: los más recientes, para que admin sepa por dónde mirar. */
export const BROKER_REPORT_CONTACTS = 20;

export type BrokerContactResult = { ok: true; contacts: number } | { ok: false };

export async function reportBrokerContact(
  deps: NotificationDeps,
  input: { userId: string; listingId: string },
  now: Date = new Date(),
): Promise<BrokerContactResult> {
  const { db } = deps;
  const [listing] = await db
    .select({
      id: listings.id,
      code: listings.code,
      title: listings.title,
      locality: localities.name,
    })
    .from(listings)
    .leftJoin(localities, eq(localities.id, listings.localityId))
    .where(
      and(
        eq(listings.id, input.listingId),
        eq(listings.ownerId, input.userId),
        isNull(listings.deletedAt),
      ),
    );
  if (!listing) return { ok: false };

  const recent = await db
    .select({
      userId: leads.userId,
      firstContactAt: leads.firstContactAt,
      lastContactAt: leads.lastContactAt,
      contactCount: leads.contactCount,
    })
    .from(leads)
    .where(eq(leads.listingId, listing.id))
    .orderBy(desc(leads.lastContactAt))
    .limit(BROKER_REPORT_CONTACTS);

  await recordAudit(db, {
    actorId: input.userId,
    action: "broker_contact_reported",
    entityType: "listing",
    entityId: listing.id,
    data: {
      contacts: recent.map((lead) => ({
        userId: lead.userId,
        firstContactAt: lead.firstContactAt.toISOString(),
        lastContactAt: lead.lastContactAt.toISOString(),
        contactCount: lead.contactCount,
      })),
    },
  });

  // A admin le llega un email por aviso y por día, aunque el dueño toque el botón varias veces.
  const day = dayKey(now);
  for (const admin of deps.adminEmails) {
    try {
      await sendEmailOnce(db, deps.transport, {
        template: "admin_review_needed",
        to: admin,
        subject: adminReviewNeededSubject(listing.code),
        react: createElement(AdminReviewNeededEmail, {
          siteUrl: deps.siteUrl,
          title: listing.title ?? "Aviso",
          code: listing.code,
          locality: listing.locality ?? "",
          reasons: [`Contactos recientes: ${recent.length}`],
          origin: "broker_contact",
        }),
        entityId: listing.id,
        occurrenceKey: `broker:${day}:${admin}`,
      });
    } catch (error) {
      // El registro ya quedó: un email que falla no deshace el aviso del dueño.
      console.error("[inmobiliaria] no se pudo avisar a admin", error);
    }
  }
  return { ok: true, contacts: recent.length };
}

import { OTHER_LISTING_STATUSES } from "@/modules/moderation/decisions";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RejectCase } from "@/components/admin/case-decisions";
import { formatDateTime } from "@/components/admin/format";
import { HoldListing } from "@/components/admin/moderation-forms";
import { AdminPageHeader, AdminSection, DataList } from "@/components/admin/page-header";
import { ListingStatusBadge } from "@/components/admin/status-badge";
import { AdminTable, Td, Th, Tr } from "@/components/admin/table";
import { ListingDetail } from "@/components/listing/listing-detail";
import { getDb } from "@/db/client";
import { formatMoney } from "@/lib/money";
import { requireAdmin } from "@/modules/auth/session";
import { ORDER_KIND_LABELS, ORDER_STATUS_LABELS } from "@/modules/moderation/labels";
import { getListingTimeline, listListingOrders } from "@/modules/moderation/listings-admin";
import { getReviewCase, isPublishedStatus } from "@/modules/moderation/queue";
import { getListingSocialShare } from "@/modules/listings/social-share";
import { holdListingAction, rejectCaseAction } from "../../revision/actions";

export const metadata: Metadata = { title: "Aviso" };

const OTHER_ACTIVE = new Set<string>(OTHER_LISTING_STATUSES);

/** P-75 Detalle de un aviso: datos, historial, órdenes y acciones de admin. */
export default async function AdminListingPage({ params }: { params: Promise<{ code: string }> }) {
  await requireAdmin(`/admin/avisos/${encodeURIComponent((await params).code)}`);
  const { code: raw } = await params;
  if (!/^\d{1,9}$/.test(raw)) notFound();
  const db = getDb();
  const now = new Date();
  const reviewCase = await getReviewCase(db, Number(raw), now);
  if (!reviewCase) notFound();
  const { listing, owner, related, preview } = reviewCase;
  const [timeline, listingOrders, socialShare] = await Promise.all([
    getListingTimeline(db, listing.id, now),
    listListingOrders(db, listing.id),
    getListingSocialShare(listing.code),
  ]);

  const visible =
    listing.status === "active" &&
    !listing.deleted &&
    listing.expiresAt !== null &&
    listing.expiresAt > now;
  const canReject = listing.status !== "rejected" && listing.status !== "draft";
  const info = {
    listingId: listing.id,
    reviewStartedAt: listing.version?.toISOString() ?? null,
    fromReports: listing.origin === "reports",
    neverPublished: listing.publishedAt === null,
    published: isPublishedStatus(listing.status),
    canSanction: owner !== null && !owner.isAdmin,
    owner: owner
      ? {
          hasPhone: Boolean(owner.whatsapp),
          hasDni: owner.hasDni,
          sharedPhoneAccounts: owner.sharedPhoneAccounts,
          sharedDniAccounts: owner.sharedDniAccounts,
          otherListings: related.filter(
            (item) => item.relation === "owner" && OTHER_ACTIVE.has(item.status),
          ).length,
        }
      : null,
  };

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={listing.title}
        back={{ href: "/admin/avisos", label: "Volver a avisos" }}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <ListingStatusBadge status={listing.status} />
            <span className="tabular-nums">#{listing.code}</span>
            {listing.deleted ? <span>· el dueño lo borró</span> : null}
          </span>
        }
      />

      {listing.status === "pending_review" ? (
        <p role="status" className="rounded-xl bg-surface px-4 py-3 text-text">
          Está en la cola de revisión.{" "}
          <Link href={`/admin/revision/${listing.code}`} className="text-primary underline">
            Abrir el caso
          </Link>
        </p>
      ) : null}

      {visible || canReject ? (
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4 sm:flex-row">
          {visible ? <HoldListing listingId={listing.id} action={holdListingAction} /> : null}
          {canReject && listing.status !== "pending_review" ? (
            <RejectCase info={info} action={rejectCaseAction} label="Dar de baja" />
          ) : null}
        </div>
      ) : null}

      <AdminSection title="Datos">
        <DataList
          items={[
            { label: "Localidad", value: listing.locality ?? "—" },
            { label: "Barrio", value: listing.neighborhood ?? "—" },
            {
              label: "Dueño",
              value: owner ? (
                <Link href={`/admin/usuarios/${owner.id}`} className="text-primary underline">
                  {owner.email}
                </Link>
              ) : (
                "—"
              ),
            },
            {
              label: "Publicado",
              value: listing.publishedAt ? formatDateTime(listing.publishedAt) : "Nunca",
            },
            { label: "Vence", value: listing.expiresAt ? formatDateTime(listing.expiresAt) : "—" },
            {
              label: "Destacado hasta",
              value: listing.featuredUntil ? formatDateTime(listing.featuredUntil) : "—",
            },
            ...(listing.rejectionReason
              ? [{ label: "Nota de la baja", value: listing.rejectionNote ?? "—" }]
              : []),
          ]}
        />
      </AdminSection>

      {socialShare ? (
        <AdminSection
          title="Imagen para Instagram"
          description="La misma que baja el dueño, para subirla a la cuenta de AlquilaCerca. El texto sugerido del dueño está en primera persona, así que acá no se muestra."
        >
          <div className="flex flex-wrap gap-4">
            {(["post", "story"] as const).map((format) => (
              <a
                key={format}
                href={socialShare.images[format].src}
                download={socialShare.images[format].fileName}
                className="flex flex-col items-center gap-2 text-primary underline"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- imagen armada por el sitio */}
                <img
                  src={socialShare.images[format].src}
                  alt=""
                  loading="lazy"
                  className="h-48 w-auto rounded-lg border border-border"
                />
                Descargar {format === "post" ? "posteo" : "historia"}
              </a>
            ))}
          </div>
        </AdminSection>
      ) : null}

      <AdminSection title="Historial">
        <ol className="flex flex-col gap-2">
          {timeline.map((event, index) => (
            <li
              key={`${event.at.toISOString()}-${index}`}
              className="rounded-lg border border-border p-3"
            >
              <p className="font-medium text-text">{event.label}</p>
              <p className="type-small text-text-muted">
                {formatDateTime(event.at)}
                {event.actor ? ` · ${event.actor}` : ""}
              </p>
              {event.detail ? <p className="type-small text-text">{event.detail}</p> : null}
            </li>
          ))}
        </ol>
      </AdminSection>

      {listingOrders.length ? (
        <AdminSection title="Órdenes">
          <AdminTable caption="Órdenes del aviso">
            <thead>
              <tr>
                <Th>Fecha</Th>
                <Th>Tipo</Th>
                <Th>Estado</Th>
                <Th>Monto</Th>
              </tr>
            </thead>
            <tbody>
              {listingOrders.map((order) => (
                <Tr key={order.id}>
                  <Td className="tabular-nums">
                    <Link href={`/admin/ordenes/${order.id}`} className="text-primary underline">
                      {formatDateTime(order.createdAt)}
                    </Link>
                  </Td>
                  <Td>
                    {ORDER_KIND_LABELS[order.kind]}
                    {order.isFounder ? " · fundador" : ""}
                  </Td>
                  <Td>{ORDER_STATUS_LABELS[order.status]}</Td>
                  <Td className="tabular-nums">{formatMoney(order.amount)}</Td>
                </Tr>
              ))}
            </tbody>
          </AdminTable>
        </AdminSection>
      ) : null}

      <AdminSection title="Cómo se ve">
        {preview ? (
          <div className="overflow-hidden rounded-xl border border-border">
            <ListingDetail listing={preview} nearbyFeatured={[]} similar={[]} mode="preview" />
          </div>
        ) : (
          <p className="text-text-muted">No se puede mostrar la vista previa de este aviso.</p>
        )}
      </AdminSection>
    </div>
  );
}

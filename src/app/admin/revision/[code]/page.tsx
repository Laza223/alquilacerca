import { OTHER_LISTING_STATUSES } from "@/modules/moderation/decisions";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ApproveCase, RejectCase } from "@/components/admin/case-decisions";
import { formatAge, formatDateTime, orDash } from "@/components/admin/format";
import { AdminPageHeader, AdminSection, DataList } from "@/components/admin/page-header";
import { RevealDni } from "@/components/admin/reveal-dni";
import { ListingStatusBadge } from "@/components/admin/status-badge";
import { ListingDetail } from "@/components/listing/listing-detail";
import { Badge } from "@/components/ui/badge";
import { getDb } from "@/db/client";
import { requireAdmin } from "@/modules/auth/session";
import { reviewOriginLabel } from "@/modules/moderation/labels";
import { isPublishedStatus, isPublishedToCheck } from "@/modules/moderation/queue";
import { getReviewCase, type ReviewCase } from "@/modules/moderation/queue";
import { approveCaseAction, rejectCaseAction, revealDniAction } from "../actions";

export const metadata: Metadata = { title: "Caso de revisión" };

/** Estados que "dar de baja sus otros avisos" alcanza (los mismos que `rejectListing`). */
const OTHER_ACTIVE = new Set<string>(OTHER_LISTING_STATUSES);

function parseCode(raw: string): number | null {
  return /^\d{1,9}$/.test(raw) ? Number(raw) : null;
}

function decisionInfo(reviewCase: ReviewCase) {
  const { listing, owner, related } = reviewCase;
  return {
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
}

/** P-72 Detalle de un caso. */
export default async function ReviewCasePage({ params }: { params: Promise<{ code: string }> }) {
  await requireAdmin(`/admin/revision/${encodeURIComponent((await params).code)}`);
  const { code: raw } = await params;
  const code = parseCode(raw);
  if (code === null) notFound();
  const reviewCase = await getReviewCase(getDb(), code);
  if (!reviewCase) notFound();
  const { listing, flags, reports, owner, related, preview, founder } = reviewCase;
  // Si el dueño ya la eliminó, no queda nada que decidir.
  const published =
    !listing.deleted &&
    isPublishedToCheck({
      status: listing.status,
      reviewFlags: flags.length ? flags : null,
    });
  const pending = !listing.deleted && (listing.status === "pending_review" || published);
  const info = decisionInfo(reviewCase);

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={listing.title}
        back={{ href: "/admin/revision", label: "Volver a la cola" }}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <ListingStatusBadge status={listing.status} />
            {pending ? (
              <Badge variant="neutral">
                {published ? "Ya publicada" : reviewOriginLabel(listing.origin)}
              </Badge>
            ) : null}
            {listing.overdue ? <Badge variant="removed">Demorado</Badge> : null}
            <span className="tabular-nums">
              #{listing.code}
              {pending && listing.startedAt
                ? ` · ${isPublishedStatus(listing.status) ? "en la lista" : "en revisión"} hace ${formatAge(listing.ageHours)}`
                : ""}
            </span>
          </span>
        }
      />

      {pending ? (
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4 sm:flex-row">
          <ApproveCase info={info} action={approveCaseAction} />
          <RejectCase
            info={info}
            action={rejectCaseAction}
            label={published ? "Dar de baja" : "Rechazar"}
          />
        </div>
      ) : (
        <p role="status" className="rounded-xl bg-surface px-4 py-3 text-text">
          Este caso ya no está en la cola.{" "}
          <Link href={`/admin/avisos/${listing.code}`} className="text-primary underline">
            Ver el aviso
          </Link>
        </p>
      )}

      {flags.length ? (
        <AdminSection title={published ? "Alertas para revisar" : "Por qué está en revisión"}>
          <ul className="flex flex-col gap-2">
            {flags.map((flag, index) => (
              <li key={`${flag.code}-${index}`} className="rounded-lg border border-border p-3">
                <p className="font-medium text-text">{flag.label}</p>
                {Object.keys(flag.detail).length ? (
                  <p className="type-small break-words text-text-muted">
                    {Object.entries(flag.detail)
                      .map(
                        ([key, value]) =>
                          `${key}: ${typeof value === "string" ? value : JSON.stringify(value)}`,
                      )
                      .join(" · ")}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </AdminSection>
      ) : null}

      {reports.length ? (
        <AdminSection title={`Reportes (${reports.length})`}>
          <ul className="flex flex-col gap-2">
            {reports.map((report) => (
              <li
                key={report.id}
                className="flex flex-col gap-1 rounded-lg border border-border p-3"
              >
                <p className="font-medium text-text">
                  {report.reasonLabel}
                  {report.status !== "open" ? (
                    <span className="font-normal text-text-muted">
                      {" "}
                      · {report.status === "upheld" ? "confirmado" : "descartado"}
                    </span>
                  ) : null}
                </p>
                {report.comment ? <p className="text-text">“{report.comment}”</p> : null}
                <p className="type-small text-text-muted">
                  {report.reporterEmail} · {formatDateTime(report.createdAt)}
                  {report.reporterDismissed > 0
                    ? ` · ${report.reporterDismissed} reportes suyos descartados antes`
                    : ""}
                </p>
              </li>
            ))}
          </ul>
        </AdminSection>
      ) : null}

      {owner ? (
        <AdminSection title="Dueño">
          <DataList
            items={[
              {
                label: "Nombre",
                value: orDash([owner.firstName, owner.lastName].filter(Boolean).join(" ")),
              },
              {
                label: "Email",
                value: (
                  <Link href={`/admin/usuarios/${owner.id}`} className="text-primary underline">
                    {owner.email}
                  </Link>
                ),
              },
              { label: "WhatsApp", value: orDash(owner.whatsapp) },
              {
                label: "DNI",
                value: owner.hasDni ? (
                  <RevealDni
                    action={revealDniAction}
                    input={{ kind: "profile" as const, userId: owner.id }}
                  />
                ) : (
                  "Sin cargar"
                ),
              },
              { label: "Cuenta creada", value: formatDateTime(owner.createdAt) },
              {
                label: "Otras cuentas con sus datos",
                value: `${owner.sharedPhoneAccounts} con el teléfono · ${owner.sharedDniAccounts} con el DNI`,
              },
              {
                label: "Estado",
                value: owner.banned
                  ? `Suspendida${owner.banReason ? `: ${owner.banReason}` : ""}`
                  : owner.isAdmin
                    ? "Admin"
                    : "Activa",
              },
              {
                label: "Bloqueos",
                value:
                  [
                    owner.blocked.phone ? "teléfono" : null,
                    owner.blocked.dni ? "DNI" : null,
                    owner.blocked.email ? "email" : null,
                  ]
                    .filter(Boolean)
                    .join(", ") || "Ninguno",
              },
            ]}
          />
        </AdminSection>
      ) : null}

      {founder ? (
        <AdminSection title="Publicaciones gratis de la localidad">
          <p className="text-text">
            {founder.used} {founder.used === 1 ? "usada" : "usadas"} de {founder.limit}.
          </p>
        </AdminSection>
      ) : null}

      {related.length ? (
        <AdminSection
          title="Otros avisos relacionados"
          description="Del mismo dueño, o de otras cuentas con el mismo teléfono."
        >
          <ul className="flex flex-col gap-2">
            {related.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/admin/avisos/${item.code}`}
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-3 hover:bg-surface"
                >
                  <ListingStatusBadge status={item.status} />
                  <span className="text-text">{item.title}</span>
                  <span className="type-small text-text-muted">
                    #{item.code}
                    {item.locality ? ` · ${item.locality}` : ""}
                    {item.relation === "phone" ? " · otra cuenta, mismo teléfono" : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </AdminSection>
      ) : null}

      <AdminSection
        title="El aviso completo"
        description={
          listing.streetText
            ? `Dirección cargada: ${listing.streetText}${listing.showExactAddress ? " (se muestra)" : " (oculta al público)"}`
            : undefined
        }
      >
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

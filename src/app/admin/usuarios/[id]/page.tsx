import { OTHER_LISTING_STATUSES } from "@/modules/moderation/decisions";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/action-button";
import { formatDateTime, orDash } from "@/components/admin/format";
import { BlockFromUser, SuspendUser } from "@/components/admin/moderation-forms";
import { AdminPageHeader, AdminSection, DataList } from "@/components/admin/page-header";
import { RevealDni } from "@/components/admin/reveal-dni";
import { ListingStatusBadge } from "@/components/admin/status-badge";
import { Badge } from "@/components/ui/badge";
import { getDb } from "@/db/client";
import { requireAdmin } from "@/modules/auth/session";
import { getAdminUser } from "@/modules/moderation/users";
import { revealDniAction } from "../../revision/actions";
import { blockUserIdentityAction, reactivateUserAction, suspendUserAction } from "../actions";

export const metadata: Metadata = { title: "Usuario" };

const SUSPENDABLE = new Set<string>(OTHER_LISTING_STATUSES);

/** P-76 Ficha de una cuenta: datos, avisos, contactos recientes, marcas y acciones. */
export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin(`/admin/usuarios/${encodeURIComponent((await params).id)}`);
  const { id } = await params;
  if (id.length > 200) notFound();
  const detail = await getAdminUser(getDb(), id);
  if (!detail) notFound();
  const { owner, listings, contacts, anomalies, history } = detail;
  const canSanction = !owner.isAdmin && owner.id !== admin.id;
  const activeListings = listings.filter((item) => SUSPENDABLE.has(item.status)).length;
  const blockable = [
    owner.whatsapp && !owner.blocked.phone ? ("phone" as const) : null,
    owner.hasDni && !owner.blocked.dni ? ("dni" as const) : null,
    !owner.blocked.email ? ("email" as const) : null,
  ].filter((kind): kind is "phone" | "dni" | "email" => kind !== null);

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={owner.email}
        back={{ href: "/admin/usuarios", label: "Volver a usuarios" }}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {owner.banned ? <Badge variant="removed">Suspendida</Badge> : <Badge>Activa</Badge>}
            {owner.isAdmin ? <Badge variant="published">Admin</Badge> : null}
          </span>
        }
      />

      {canSanction ? (
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:flex-wrap">
          {owner.banned ? (
            <ActionButton
              action={reactivateUserAction}
              input={{ userId: owner.id }}
              label="Reactivar"
              variant="primary"
              confirmTitle="¿Reactivar la cuenta?"
              confirmDescription="Vuelve a poder publicar, pagar, contactar y reportar. Los avisos dados de baja no vuelven."
              successMessage="Cuenta reactivada."
            />
          ) : (
            <SuspendUser
              userId={owner.id}
              activeListings={activeListings}
              action={suspendUserAction}
            />
          )}
          <BlockFromUser userId={owner.id} available={blockable} action={blockUserIdentityAction} />
        </div>
      ) : null}

      <AdminSection title="Datos">
        <DataList
          items={[
            {
              label: "Nombre",
              value: orDash([owner.firstName, owner.lastName].filter(Boolean).join(" ")),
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
            ...(owner.banned
              ? [{ label: "Motivo de la suspensión", value: orDash(owner.banReason) }]
              : []),
          ]}
        />
      </AdminSection>

      <AdminSection title={`Avisos (${listings.length})`}>
        {listings.length ? (
          <ul className="flex flex-col gap-2">
            {listings.map((item) => (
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
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-text-muted">No publicó nada.</p>
        )}
      </AdminSection>

      <AdminSection
        title="Contactos recientes"
        description="Avisos a los que escribió por WhatsApp, el último primero."
      >
        {anomalies.length ? (
          <p role="status" className="rounded-xl bg-danger/10 px-4 py-3 text-danger">
            Contactó muchos avisos en poco tiempo:{" "}
            {anomalies
              .map(
                (item) =>
                  `${formatDateTime(item.at)}${item.contactsLast24h ? ` (${item.contactsLast24h} en 24 h)` : ""}`,
              )
              .join(", ")}
            .
          </p>
        ) : null}
        {contacts.length ? (
          <ul className="flex flex-col gap-2">
            {contacts.map((contact) => (
              <li key={contact.code} className="rounded-lg border border-border p-3">
                <Link href={`/admin/avisos/${contact.code}`} className="text-primary underline">
                  #{contact.code} {contact.title}
                </Link>
                <p className="type-small text-text-muted">
                  Último: {formatDateTime(contact.lastContactAt)} · {contact.contactCount}{" "}
                  {contact.contactCount === 1 ? "vez" : "veces"}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-text-muted">No contactó ningún aviso.</p>
        )}
      </AdminSection>

      {history.length ? (
        <AdminSection title="Historial de la cuenta">
          <ul className="flex flex-col gap-2">
            {history.map((item, index) => (
              <li
                key={`${item.at.toISOString()}-${index}`}
                className="rounded-lg border border-border p-3"
              >
                <p className="font-medium text-text">{item.action}</p>
                <p className="type-small text-text-muted">
                  {formatDateTime(item.at)}
                  {item.actor ? ` · ${item.actor}` : ""}
                  {item.detail ? ` · ${item.detail}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </AdminSection>
      ) : null}
    </div>
  );
}

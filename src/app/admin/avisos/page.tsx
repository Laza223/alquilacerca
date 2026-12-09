import type { Metadata } from "next";
import Link from "next/link";
import { FilterForm, FilterInput, FilterSelect } from "@/components/admin/filter-form";
import { formatDateTime } from "@/components/admin/format";
import { AdminEmpty, AdminPageHeader } from "@/components/admin/page-header";
import { AdminPagination } from "@/components/admin/pagination";
import { ListingStatusBadge } from "@/components/admin/status-badge";
import { AdminTable, Td, Th, Tr } from "@/components/admin/table";
import { getDb } from "@/db/client";
import { formatDate } from "@/lib/dates";
import { requireAdmin } from "@/modules/auth/session";
import { LISTING_STATUSES } from "@/modules/listings/state";
import { LISTING_STATUS_LABELS } from "@/modules/moderation/labels";
import {
  listLocalityOptions,
  parseListingStatus,
  searchAdminListings,
} from "@/modules/moderation/listings-admin";

export const metadata: Metadata = { title: "Avisos" };

type Search = { q?: string; estado?: string; localidad?: string; pagina?: string };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** P-75 Avisos: buscador por código, dueño, localidad y estado. */
export default async function AdminListingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin("/admin/avisos");
  const raw = await searchParams;
  const params: Search = {
    q: first(raw.q)?.slice(0, 200),
    estado: first(raw.estado),
    localidad: first(raw.localidad),
    pagina: first(raw.pagina),
  };
  const db = getDb();
  const localityOptions = await listLocalityOptions(db);
  const status = parseListingStatus(params.estado);
  const localityId = localityOptions.some((option) => option.value === params.localidad)
    ? params.localidad
    : undefined;
  const page = Math.max(1, Number.parseInt(params.pagina ?? "1", 10) || 1);
  const result = await searchAdminListings(db, { q: params.q, status, localityId, page });

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Avisos" description={`${result.total} avisos encontrados.`} />
      <FilterForm action="/admin/avisos">
        <FilterInput
          name="q"
          label="Código, email del dueño o título"
          defaultValue={params.q}
          type="search"
        />
        <FilterSelect
          name="estado"
          label="Estado"
          defaultValue={status}
          options={LISTING_STATUSES.map((value) => ({
            value,
            label: LISTING_STATUS_LABELS[value],
          }))}
        />
        <FilterSelect
          name="localidad"
          label="Localidad"
          defaultValue={localityId}
          options={localityOptions}
          allLabel="Todas"
        />
      </FilterForm>
      {result.rows.length === 0 ? (
        <AdminEmpty title="No hay avisos con esos filtros" />
      ) : (
        <AdminTable caption="Avisos">
          <thead>
            <tr>
              <Th>Código</Th>
              <Th>Aviso</Th>
              <Th>Estado</Th>
              <Th>Localidad</Th>
              <Th>Dueño</Th>
              <Th>Vence</Th>
            </tr>
          </thead>
          <tbody>
            {result.rows.map((row) => (
              <Tr key={row.id}>
                <Td className="tabular-nums">
                  <Link href={`/admin/avisos/${row.code}`} className="text-primary underline">
                    #{row.code}
                  </Link>
                </Td>
                <Td className="max-w-64 truncate">{row.title}</Td>
                <Td>
                  <ListingStatusBadge status={row.status} />
                  {row.deleted ? <span className="ml-2 text-text-muted">borrado</span> : null}
                </Td>
                <Td>{row.locality ?? "—"}</Td>
                <Td>{row.ownerEmail ?? "—"}</Td>
                <Td
                  className="tabular-nums"
                  title={row.expiresAt ? formatDateTime(row.expiresAt) : undefined}
                >
                  {row.expiresAt ? formatDate(row.expiresAt) : "—"}
                </Td>
              </Tr>
            ))}
          </tbody>
        </AdminTable>
      )}
      <AdminPagination
        basePath="/admin/avisos"
        params={{ q: params.q, estado: status, localidad: localityId }}
        page={page}
        totalPages={result.totalPages}
      />
    </div>
  );
}

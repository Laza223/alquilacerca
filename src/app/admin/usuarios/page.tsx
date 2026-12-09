import type { Metadata } from "next";
import Link from "next/link";
import { FilterForm, FilterInput, FilterSelect } from "@/components/admin/filter-form";
import { AdminEmpty, AdminPageHeader } from "@/components/admin/page-header";
import { AdminPagination } from "@/components/admin/pagination";
import { AdminTable, Td, Th, Tr } from "@/components/admin/table";
import { Badge } from "@/components/ui/badge";
import { getDb } from "@/db/client";
import { formatDate } from "@/lib/dates";
import { requireAdmin } from "@/modules/auth/session";
import { parseUserFilter, searchUsers } from "@/modules/moderation/users";

export const metadata: Metadata = { title: "Usuarios" };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** P-76 Usuarios: buscador por email, nombre o teléfono. */
export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin("/admin/usuarios");
  const raw = await searchParams;
  const q = first(raw.q)?.slice(0, 200);
  const filter = parseUserFilter(first(raw.filtro));
  const page = Math.max(1, Number.parseInt(first(raw.pagina) ?? "1", 10) || 1);
  const result = await searchUsers(getDb(), { q, filter, page });

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Usuarios"
        description={`${result.total} cuentas encontradas.`}
        actions={
          <Link
            href="/admin/bloqueos"
            className="inline-flex h-11 items-center rounded-lg border border-border px-4 text-text hover:bg-surface"
          >
            Ver bloqueos
          </Link>
        }
      />
      <FilterForm action="/admin/usuarios">
        <FilterInput name="q" label="Email, nombre o teléfono" defaultValue={q} type="search" />
        <FilterSelect
          name="filtro"
          label="Cuentas"
          defaultValue={filter}
          allLabel="Todas"
          options={[
            { value: "banned", label: "Suspendidas" },
            { value: "admins", label: "Admins" },
          ]}
        />
      </FilterForm>
      {result.rows.length === 0 ? (
        <AdminEmpty title="No hay cuentas con esos filtros" />
      ) : (
        <AdminTable caption="Usuarios">
          <thead>
            <tr>
              <Th>Email</Th>
              <Th>Nombre</Th>
              <Th>WhatsApp</Th>
              <Th>Avisos</Th>
              <Th>Alta</Th>
            </tr>
          </thead>
          <tbody>
            {result.rows.map((row) => (
              <Tr key={row.id}>
                <Td>
                  <Link href={`/admin/usuarios/${row.id}`} className="text-primary underline">
                    {row.email}
                  </Link>
                  {row.banned ? (
                    <Badge variant="removed" className="ml-2">
                      Suspendida
                    </Badge>
                  ) : null}
                  {row.isAdmin ? (
                    <Badge variant="published" className="ml-2">
                      Admin
                    </Badge>
                  ) : null}
                </Td>
                <Td>{row.name ?? "—"}</Td>
                <Td className="tabular-nums">{row.whatsapp ?? "—"}</Td>
                <Td className="tabular-nums">{row.listings}</Td>
                <Td className="tabular-nums">{formatDate(row.createdAt)}</Td>
              </Tr>
            ))}
          </tbody>
        </AdminTable>
      )}
      <AdminPagination
        basePath="/admin/usuarios"
        params={{ q, filtro: filter }}
        page={page}
        totalPages={result.totalPages}
      />
    </div>
  );
}

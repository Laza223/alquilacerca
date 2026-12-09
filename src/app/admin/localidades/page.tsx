import type { Metadata } from "next";
import Link from "next/link";
import { AdminTable, Td, Th, Tr } from "@/components/admin/table";
import { AdminEmpty, AdminPageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { requireAdmin } from "@/modules/auth/session";
import { listAdminLocalities } from "@/modules/geo/admin";

export const metadata: Metadata = { title: "Localidades" };

/** P-73 Localidades y barrios: estado, barrios, avisos visibles y cupo fundador de cada una. */
export default async function LocalitiesPage() {
  await requireAdmin("/admin/localidades");
  const rows = await listAdminLocalities(getDb(), new Date());
  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Localidades"
        description="Abrí una ciudad nueva sin tocar código: creala, cargá sus barrios y sus precios, y activala."
        actions={
          <Button asChild size="md">
            <Link href="/admin/localidades/nueva">Nueva localidad</Link>
          </Button>
        }
      />
      {rows.length === 0 ? (
        <AdminEmpty title="Todavía no hay localidades" />
      ) : (
        <AdminTable caption="Localidades">
          <thead>
            <tr>
              <Th>Localidad</Th>
              <Th>Partido</Th>
              <Th>Estado</Th>
              <Th className="text-right">Barrios</Th>
              <Th className="text-right">Avisos visibles</Th>
              <Th className="text-right">Cupo fundador</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Tr key={row.id}>
                <Td>
                  <Link
                    href={`/admin/localidades/${row.id}`}
                    className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline"
                  >
                    {row.name}
                  </Link>
                </Td>
                <Td>{row.districtName}</Td>
                <Td>
                  <Badge variant={row.status === "active" ? "published" : "neutral"}>
                    {row.status === "active" ? "Activa" : "Inactiva"}
                  </Badge>
                </Td>
                <Td className="text-right tabular-nums">{row.neighborhoodsCount}</Td>
                <Td className="text-right tabular-nums">{row.visibleListings}</Td>
                <Td className="text-right tabular-nums">
                  {row.founder.paid} usados · {row.founder.reserved} reservados · límite{" "}
                  {row.founder.limit}
                </Td>
              </Tr>
            ))}
          </tbody>
        </AdminTable>
      )}
    </div>
  );
}

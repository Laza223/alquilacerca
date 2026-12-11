import type { Metadata } from "next";
import Link from "next/link";
import { FilterForm, FilterInput, FilterSelect } from "@/components/admin/filter-form";
import { formatDateTime } from "@/components/admin/format";
import { ResolveIssue } from "@/components/admin/orders-forms";
import { AdminEmpty, AdminPageHeader, AdminSection } from "@/components/admin/page-header";
import { AdminPagination } from "@/components/admin/pagination";
import { AdminTable, Td, Th, Tr } from "@/components/admin/table";
import { getDb } from "@/db/client";
import { formatMoney } from "@/lib/money";
import { requireAdmin } from "@/modules/auth/session";
import {
  ORDER_KIND_LABELS,
  ORDER_STATUS_LABELS,
  REFUND_REASON_LABELS,
} from "@/modules/moderation/labels";
import { listOpenPaymentIssues } from "@/modules/payments/issues";
import { parseOrderFilters, searchOrders } from "@/modules/payments/orders-admin";
import { resolveIssueAction } from "./actions";

export const metadata: Metadata = { title: "Órdenes" };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** P-77 Órdenes y facturación. */
export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin("/admin/ordenes");
  const raw = await searchParams;
  const params = {
    q: first(raw.q)?.slice(0, 200),
    estado: first(raw.estado),
    tipo: first(raw.tipo),
    facturacion: first(raw.facturacion),
    desde: first(raw.desde),
    hasta: first(raw.hasta),
  };
  const filters = parseOrderFilters(params, first(raw.pagina));
  const db = getDb();
  const [result, issues] = await Promise.all([
    searchOrders(db, filters),
    listOpenPaymentIssues(db),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Órdenes"
        description={`${result.total} órdenes encontradas.`}
        actions={
          <Link
            href="/admin/ordenes/exportar"
            className="inline-flex h-11 items-center rounded-lg border border-border px-4 text-text hover:bg-surface"
          >
            Exportar para facturar
          </Link>
        }
      />

      {issues.length ? (
        <AdminSection
          title={`Pagos con problemas (${issues.length})`}
          description="Pagos que el sistema no pudo aplicar solo. Resolvelos en Mercado Pago y marcalos acá."
        >
          <ul className="flex flex-col gap-2">
            {issues.map((issue) => (
              <li
                key={issue.id}
                className="flex flex-col gap-2 rounded-lg border border-danger/30 p-3"
              >
                <p className="font-medium text-text">{issue.label}</p>
                <p className="type-small text-text-muted">
                  {formatDateTime(issue.createdAt)}
                  {issue.paymentId ? ` · pago ${issue.paymentId}` : ""}
                  {issue.details.length ? ` · ${issue.details.join(" · ")}` : ""}
                </p>
                <div className="flex flex-wrap gap-2">
                  {issue.orderId ? (
                    <Link
                      href={`/admin/ordenes/${issue.orderId}`}
                      className="inline-flex h-11 items-center text-primary underline"
                    >
                      Ver la orden
                    </Link>
                  ) : null}
                  <ResolveIssue issueId={issue.id} action={resolveIssueAction} />
                </div>
              </li>
            ))}
          </ul>
        </AdminSection>
      ) : null}

      <FilterForm action="/admin/ordenes">
        <FilterInput
          name="q"
          label="Email, código del aviso o pago"
          defaultValue={params.q}
          type="search"
        />
        <FilterSelect
          name="estado"
          label="Estado"
          defaultValue={filters.status}
          options={Object.entries(ORDER_STATUS_LABELS).map(([value, label]) => ({ value, label }))}
        />
        <FilterSelect
          name="tipo"
          label="Tipo"
          defaultValue={filters.kind}
          options={Object.entries(ORDER_KIND_LABELS).map(([value, label]) => ({ value, label }))}
        />
        <FilterSelect
          name="facturacion"
          label="Facturación"
          defaultValue={filters.uninvoiced ? "pendiente" : undefined}
          allLabel="Todas"
          options={[{ value: "pendiente", label: "Pagas sin facturar" }]}
        />
        <FilterInput name="desde" label="Creada desde" type="date" defaultValue={params.desde} />
        <FilterInput name="hasta" label="Creada hasta" type="date" defaultValue={params.hasta} />
      </FilterForm>

      {result.rows.length === 0 ? (
        <AdminEmpty title="No hay órdenes con esos filtros" />
      ) : (
        <AdminTable caption="Órdenes">
          <thead>
            <tr>
              <Th>Fecha</Th>
              <Th>Tipo</Th>
              <Th>Estado</Th>
              <Th>Monto</Th>
              <Th>Pagador</Th>
              <Th>Aviso</Th>
              <Th>Comprobante</Th>
            </tr>
          </thead>
          <tbody>
            {result.rows.map((row) => (
              <Tr key={row.id}>
                <Td className="tabular-nums">
                  <Link href={`/admin/ordenes/${row.id}`} className="text-primary underline">
                    {formatDateTime(row.createdAt)}
                  </Link>
                </Td>
                <Td>
                  {ORDER_KIND_LABELS[row.kind]}
                  {row.isFounder ? " · fundador" : ""}
                </Td>
                <Td>
                  {ORDER_STATUS_LABELS[row.status]}
                  {row.refundReason ? ` · ${REFUND_REASON_LABELS[row.refundReason]}` : ""}
                </Td>
                <Td className="tabular-nums">{formatMoney(row.amount)}</Td>
                <Td>{row.payerEmail}</Td>
                <Td className="tabular-nums">
                  <Link
                    href={`/admin/avisos/${row.listingCode}`}
                    className="text-primary underline"
                  >
                    #{row.listingCode}
                  </Link>
                </Td>
                <Td>{row.invoiceNumber ?? (row.status === "paid" ? "Sin facturar" : "—")}</Td>
              </Tr>
            ))}
          </tbody>
        </AdminTable>
      )}
      <AdminPagination
        basePath="/admin/ordenes"
        params={{
          q: params.q,
          estado: filters.status,
          tipo: filters.kind,
          facturacion: filters.uninvoiced ? "pendiente" : undefined,
          desde: params.desde,
          hasta: params.hasta,
        }}
        page={filters.page}
        totalPages={result.totalPages}
      />
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { FilterForm, FilterSelect } from "@/components/admin/filter-form";
import { formatDateTime } from "@/components/admin/format";
import { AdminEmpty, AdminPageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { getDb } from "@/db/client";
import { requireAdmin } from "@/modules/auth/session";
import { WITHDRAWAL_STATUS_LABELS } from "@/modules/moderation/labels";
import { isCancellationCode } from "@/modules/payments/cancellations";
import { listWithdrawals, parseWithdrawalStatus } from "@/modules/payments/withdrawal-admin";

export const metadata: Metadata = { title: "Arrepentimientos" };

/** P-78 Pedidos de arrepentimiento, los más nuevos primero. */
export default async function WithdrawalsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin("/admin/arrepentimientos");
  const raw = (await searchParams).estado;
  const status = parseWithdrawalStatus(Array.isArray(raw) ? raw[0] : raw);
  const rows = await listWithdrawals(getDb(), { status });
  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Arrepentimientos y bajas"
        description="Los códigos ARR son arrepentimientos: la devolución se hace desde el panel de Mercado Pago. Los códigos BAJA son pedidos de baja."
      />
      <FilterForm action="/admin/arrepentimientos">
        <FilterSelect
          name="estado"
          label="Estado"
          defaultValue={status}
          options={(["received", "approved", "rejected"] as const).map((value) => ({
            value,
            label: WITHDRAWAL_STATUS_LABELS[value],
          }))}
        />
      </FilterForm>
      {rows.length === 0 ? (
        <AdminEmpty title="No hay pedidos" />
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => (
            <li key={row.id}>
              <Link
                href={`/admin/arrepentimientos/${row.id}`}
                className="flex flex-col gap-1 rounded-xl border border-border p-4 hover:bg-surface"
              >
                <span className="flex flex-wrap items-center gap-2">
                  <Badge variant={row.view === "received" ? "published" : "neutral"}>
                    {WITHDRAWAL_STATUS_LABELS[row.view]}
                  </Badge>
                  <span className="font-semibold text-text">{row.code}</span>
                  <span className="type-small text-text-muted">
                    {formatDateTime(row.createdAt)}
                  </span>
                </span>
                <span className="text-text">
                  {row.fullName} · {row.email}
                </span>
                <span className="type-small text-text-muted">
                  {isCancellationCode(row.code)
                    ? row.referenceText
                    : row.order
                      ? `Orden asociada · aviso #${row.order.listingCode}`
                      : "Sin orden asociada"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

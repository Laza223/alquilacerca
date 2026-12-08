import { cn } from "cn";
import type { Metadata } from "next";
import Link from "next/link";
import type * as React from "react";
import { AdminPageHeader, AdminSection } from "@/components/admin/page-header";
import { AdminTable, Td, Th, Tr } from "@/components/admin/table";
import { getDb } from "@/db/client";
import { formatDateLong } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { requireAdmin } from "@/modules/auth/session";
import {
  getDashboard,
  parseDashboardPeriod,
  type DashboardPeriod,
} from "@/modules/moderation/dashboard";

export const metadata: Metadata = { title: "Tablero" };

const PERIOD_LABELS: Record<DashboardPeriod, string> = {
  hoy: "Hoy",
  "7": "Últimos 7 días",
  "30": "Últimos 30 días",
};

function Stat({
  label,
  value,
  detail,
  href,
  alert = false,
}: {
  label: string;
  value: string;
  detail?: string;
  href?: string;
  alert?: boolean;
}) {
  const body = (
    <>
      <span className="type-small text-text-muted">{label}</span>
      <span className={cn("type-h2 tabular-nums", alert ? "text-danger" : "text-text")}>
        {value}
      </span>
      {detail ? <span className="type-small text-text-muted">{detail}</span> : null}
    </>
  );
  const className = cn(
    "flex flex-col gap-1 rounded-xl border p-4",
    alert ? "border-danger/40" : "border-border",
    href ? "hover:bg-surface" : undefined,
  );
  return href ? (
    <Link href={href} className={className}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

function StatGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">{children}</div>;
}

/** P-70 Tablero. */
export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin("/admin");
  const raw = (await searchParams).periodo;
  const period = parseDashboardPeriod(Array.isArray(raw) ? raw[0] : raw);
  const data = await getDashboard(getDb(), period);

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader title="Tablero" />

      <AdminSection title="Para resolver">
        <StatGrid>
          <Stat
            label="Casos en la cola"
            value={String(data.queue.total)}
            detail={
              data.queue.overdue
                ? `${data.queue.overdue} con más de ${data.queue.targetHours} horas`
                : `Ninguno con más de ${data.queue.targetHours} horas`
            }
            href="/admin/revision"
            alert={data.queue.overdue > 0}
          />
          <Stat
            label="Pagos con problemas"
            value={String(data.openPaymentIssues)}
            href="/admin/ordenes"
            alert={data.openPaymentIssues > 0}
          />
          <Stat
            label="Arrepentimientos sin responder"
            value={String(data.pendingWithdrawals)}
            href="/admin/arrepentimientos?estado=received"
            alert={data.pendingWithdrawals > 0}
          />
        </StatGrid>
      </AdminSection>

      <AdminSection
        title="Movimiento"
        description={`Desde el ${formatDateLong(data.since)} hasta ahora.`}
      >
        <nav aria-label="Período" className="flex flex-wrap gap-2">
          {(Object.keys(PERIOD_LABELS) as DashboardPeriod[]).map((key) => (
            <Link
              key={key}
              href={key === "7" ? "/admin" : `/admin?periodo=${key}`}
              aria-current={key === period ? "page" : undefined}
              className={cn(
                "inline-flex h-11 items-center rounded-full border px-4",
                key === period
                  ? "border-primary bg-primary-tint font-semibold text-primary"
                  : "border-border text-text hover:bg-surface",
              )}
            >
              {PERIOD_LABELS[key]}
            </Link>
          ))}
        </nav>
        <StatGrid>
          <Stat
            label="Ingresos"
            value={formatMoney(data.revenue.amount)}
            detail={`${data.revenue.orders} ${data.revenue.orders === 1 ? "cobro" : "cobros"}, ${data.revenue.founderOrders} a precio fundador`}
          />
          <Stat
            label="Devoluciones"
            value={formatMoney(data.refunds.amount)}
            detail={`${data.refunds.orders} ${data.refunds.orders === 1 ? "orden" : "órdenes"}`}
          />
          <Stat
            label="Contactos"
            value={String(data.contacts)}
            detail="Personas que escribieron a un aviso por primera vez"
          />
          <Stat
            label="Avisos publicados hoy"
            value={String(data.visibleListings)}
            href="/admin/avisos?estado=active"
          />
        </StatGrid>
      </AdminSection>

      <AdminSection title="Por localidad">
        <AdminTable caption="Avisos y cupo fundador por localidad">
          <thead>
            <tr>
              <Th>Localidad</Th>
              <Th>Estado</Th>
              <Th>Avisos publicados</Th>
              <Th>Cupo fundador</Th>
            </tr>
          </thead>
          <tbody>
            {data.localities.map((row) => (
              <Tr key={row.id}>
                <Td>
                  <Link href={`/admin/localidades/${row.id}`} className="text-primary underline">
                    {row.name}
                  </Link>
                </Td>
                <Td>{row.status === "active" ? "Activa" : "Inactiva"}</Td>
                <Td className="tabular-nums">{row.visibleListings}</Td>
                <Td className="tabular-nums">
                  {row.founder.available} libres de {row.founder.limit}
                  <span className="text-text-muted">
                    {" "}
                    ({row.founder.paid} pagos, {row.founder.reserved} reservados)
                  </span>
                </Td>
              </Tr>
            ))}
          </tbody>
        </AdminTable>
      </AdminSection>
    </div>
  );
}

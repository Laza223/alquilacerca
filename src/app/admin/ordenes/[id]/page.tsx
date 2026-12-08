import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDateTime } from "@/components/admin/format";
import { InvoiceOrder, RefundReasonForm, ResolveIssue } from "@/components/admin/orders-forms";
import { AdminPageHeader, AdminSection, DataList } from "@/components/admin/page-header";
import { RevealDni } from "@/components/admin/reveal-dni";
import { getDb } from "@/db/client";
import { formatMoney } from "@/lib/money";
import { requireAdmin } from "@/modules/auth/session";
import {
  ORDER_KIND_LABELS,
  ORDER_STATUS_LABELS,
  REFUND_REASON_LABELS,
  WITHDRAWAL_STATUS_LABELS,
} from "@/modules/moderation/labels";
import { getOrderDetail } from "@/modules/payments/orders-admin";
import { revealDniAction } from "../../revision/actions";
import { markInvoicedAction, resolveIssueAction, setRefundReasonAction } from "../actions";

export const metadata: Metadata = { title: "Orden" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** P-77 Detalle de una orden: datos del pagador, facturación y devolución. */
export default async function AdminOrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin(`/admin/ordenes/${encodeURIComponent((await params).id)}`);
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const order = await getOrderDetail(getDb(), id);
  if (!order) notFound();
  const charged = order.status === "paid" || order.status === "refunded";

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={`${ORDER_KIND_LABELS[order.kind]} · ${formatMoney(order.amount)}`}
        back={{ href: "/admin/ordenes", label: "Volver a órdenes" }}
        description={`${ORDER_STATUS_LABELS[order.status]}${order.isFounder ? " · precio fundador" : ""}`}
      />

      {charged ? (
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:flex-wrap">
          <InvoiceOrder
            orderId={order.id}
            current={order.invoiceNumber}
            action={markInvoicedAction}
          />
          {order.status === "refunded" ? (
            <RefundReasonForm
              orderId={order.id}
              current={order.refundReason}
              action={setRefundReasonAction}
            />
          ) : null}
        </div>
      ) : null}

      <AdminSection title="Orden">
        <DataList
          items={[
            { label: "Creada", value: formatDateTime(order.createdAt) },
            { label: "Pagada", value: order.paidAt ? formatDateTime(order.paidAt) : "—" },
            { label: "Precio de lista", value: formatMoney(order.listPrice) },
            { label: "Días", value: String(order.days) },
            { label: "Pago de Mercado Pago", value: order.mpPaymentId ?? "—" },
            {
              label: "Aviso",
              value: (
                <Link
                  href={`/admin/avisos/${order.listingCode}`}
                  className="text-primary underline"
                >
                  #{order.listingCode} {order.listingTitle}
                </Link>
              ),
            },
            {
              label: "Facturada",
              value: order.invoicedAt
                ? `${order.invoiceNumber ?? ""} · ${formatDateTime(order.invoicedAt)}`
                : "No",
            },
            ...(order.status === "refunded"
              ? [
                  {
                    label: "Devolución",
                    value: `${order.refundAmount !== null ? formatMoney(order.refundAmount) : "—"}${
                      order.refundedAt ? ` · ${formatDateTime(order.refundedAt)}` : ""
                    } · ${order.refundReason ? REFUND_REASON_LABELS[order.refundReason] : "sin motivo anotado"}`,
                  },
                ]
              : []),
          ]}
        />
      </AdminSection>

      <AdminSection title="Pagador">
        <DataList
          items={[
            {
              label: "Cuenta",
              value: (
                <Link href={`/admin/usuarios/${order.payerId}`} className="text-primary underline">
                  {order.payerEmail}
                </Link>
              ),
            },
            {
              label: "Nombre y apellido (declaración)",
              value: order.declaration
                ? `${order.declaration.firstName} ${order.declaration.lastName}`
                : "Sin declaración",
            },
            {
              label: "DNI",
              value: order.declaration ? (
                <RevealDni
                  action={revealDniAction}
                  input={{ kind: "declaration" as const, declarationId: order.declaration.id }}
                />
              ) : (
                <RevealDni
                  action={revealDniAction}
                  input={{ kind: "profile" as const, userId: order.payerId }}
                />
              ),
            },
            ...(order.declaration
              ? [
                  {
                    label: "Declaración aceptada",
                    value: formatDateTime(order.declaration.acceptedAt),
                  },
                ]
              : []),
          ]}
        />
      </AdminSection>

      {order.issues.length ? (
        <AdminSection title="Problemas con el pago">
          <ul className="flex flex-col gap-2">
            {order.issues.map((issue) => (
              <li
                key={issue.id}
                className="flex flex-col gap-2 rounded-lg border border-danger/30 p-3"
              >
                <p className="font-medium text-text">{issue.label}</p>
                <p className="type-small text-text-muted">
                  {formatDateTime(issue.createdAt)}
                  {issue.details.length ? ` · ${issue.details.join(" · ")}` : ""}
                </p>
                <div>
                  <ResolveIssue issueId={issue.id} action={resolveIssueAction} />
                </div>
              </li>
            ))}
          </ul>
        </AdminSection>
      ) : null}

      {order.withdrawals.length ? (
        <AdminSection title="Pedidos de arrepentimiento">
          <ul className="flex flex-col gap-2">
            {order.withdrawals.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/admin/arrepentimientos/${item.id}`}
                  className="text-primary underline"
                >
                  {item.code}
                </Link>{" "}
                · {WITHDRAWAL_STATUS_LABELS[item.status]}
              </li>
            ))}
          </ul>
        </AdminSection>
      ) : null}
    </div>
  );
}

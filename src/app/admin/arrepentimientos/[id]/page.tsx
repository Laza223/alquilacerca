import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/action-button";
import { formatDateTime, orDash } from "@/components/admin/format";
import { ResolveWithdrawal } from "@/components/admin/orders-forms";
import { AdminPageHeader, AdminSection, DataList } from "@/components/admin/page-header";
import { getDb } from "@/db/client";
import { formatMoney } from "@/lib/money";
import { requireAdmin } from "@/modules/auth/session";
import { ORDER_STATUS_LABELS, WITHDRAWAL_STATUS_LABELS } from "@/modules/moderation/labels";
import { isCancellationCode } from "@/modules/payments/cancellations";
import { getWithdrawal } from "@/modules/payments/withdrawal-admin";
import { linkWithdrawalAction, resolveWithdrawalAction } from "../actions";

export const metadata: Metadata = { title: "Arrepentimiento" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** P-78 Un pedido de arrepentimiento: asociarlo a su orden y responder. */
export default async function WithdrawalPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin(`/admin/arrepentimientos/${encodeURIComponent((await params).id)}`);
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const found = await getWithdrawal(getDb(), id);
  if (!found) notFound();
  const { request, candidates } = found;
  const open = request.view === "received";
  const cancellation = isCancellationCode(request.code);

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={`${cancellation ? "Baja" : "Pedido"} ${request.code}`}
        back={{ href: "/admin/arrepentimientos", label: "Volver a arrepentimientos" }}
        description={`${WITHDRAWAL_STATUS_LABELS[request.view]} · recibido el ${formatDateTime(request.createdAt)}`}
      />

      {open ? (
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4">
          <ResolveWithdrawal
            withdrawalId={request.id}
            hasOrder={request.order !== null}
            cancellation={cancellation}
            action={resolveWithdrawalAction}
          />
          {cancellation ? (
            <p className="type-small text-text-muted">
              Antes de aprobar, confirmá que quien pide es la persona dueña de la cuenta. Al aprobar
              se elimina el aviso (o, si pidió la cuenta, todos sus avisos y sus datos) y le llega
              la constancia.
            </p>
          ) : request.order ? null : (
            <p className="type-small text-text-muted">Para aprobarlo, primero asociá la orden.</p>
          )}
        </div>
      ) : null}

      <AdminSection title="Lo que escribió">
        <DataList
          items={[
            { label: "Nombre", value: request.fullName },
            { label: "Email", value: request.email },
            { label: "Teléfono", value: orDash(request.phone) },
            { label: "Código del aviso o dato del pago", value: request.referenceText },
            { label: "Comentario", value: orDash(request.comment) },
          ]}
        />
      </AdminSection>

      {cancellation ? null : (
        <AdminSection title="Orden asociada">
          {request.order ? (
            <div className="flex flex-col gap-2">
              <DataList
                items={[
                  {
                    label: "Orden",
                    value: (
                      <Link
                        href={`/admin/ordenes/${request.order.id}`}
                        className="text-primary underline"
                      >
                        {formatMoney(request.order.amount)} ·{" "}
                        {ORDER_STATUS_LABELS[request.order.status]}
                      </Link>
                    ),
                  },
                  { label: "Aviso", value: `#${request.order.listingCode}` },
                  { label: "Pagó", value: request.order.payerEmail },
                  {
                    label: "Pagada",
                    value: request.order.paidAt
                      ? `${formatDateTime(request.order.paidAt)}${
                          request.order.daysFromPayment !== null
                            ? ` · pidió el arrepentimiento ${request.order.daysFromPayment} días después`
                            : ""
                        }`
                      : "—",
                  },
                ]}
              />
              {request.emailMismatch ? (
                <p role="status" className="rounded-xl bg-danger/10 px-4 py-3 text-danger">
                  El email del pedido no es el de la cuenta que pagó. El formulario no pide sesión:
                  confirmá que es la misma persona antes de aprobar.
                </p>
              ) : null}
            </div>
          ) : (
            <p className="text-text-muted">Todavía no está asociado a ninguna orden.</p>
          )}
        </AdminSection>
      )}

      {open && !cancellation ? (
        <AdminSection
          title="Órdenes que pueden ser"
          description="Por el código del aviso o el número de pago que escribió, o por su email."
        >
          {candidates.length ? (
            <ul className="flex flex-col gap-2">
              {candidates.map((candidate) => (
                <li
                  key={candidate.id}
                  className="flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-text">
                      {formatMoney(candidate.amount)} · aviso #{candidate.listingCode} ·{" "}
                      {candidate.payerEmail}
                    </p>
                    <p className="type-small text-text-muted">
                      {candidate.paidAt ? `Pagada el ${formatDateTime(candidate.paidAt)} · ` : ""}
                      {candidate.why}
                    </p>
                  </div>
                  {request.order?.id === candidate.id ? (
                    <span className="type-small text-primary">Asociada</span>
                  ) : (
                    <ActionButton
                      action={linkWithdrawalAction}
                      input={{ withdrawalId: request.id, orderId: candidate.id }}
                      label="Asociar"
                      confirmTitle="¿Asociar esta orden al pedido?"
                    />
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-text-muted">
              No encontramos órdenes cobradas que coincidan. Buscala en Órdenes y escribile a la
              persona si hace falta.
            </p>
          )}
        </AdminSection>
      ) : null}
    </div>
  );
}

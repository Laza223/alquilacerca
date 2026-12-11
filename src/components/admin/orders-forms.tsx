"use client";

import { useState } from "react";
import { SelectField, TextField } from "@/components/publish/form-controls";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/modules/auth/guards";
import {
  REFUND_REASON_LABELS,
  REFUND_REASONS,
  type RefundReason,
} from "@/modules/moderation/labels";
import { ConfirmDialog, withDraftReset } from "./confirm-dialog";
import { TextAreaField } from "./fields";
import { useAdminAction } from "./use-admin-action";

function errorOf(state: ReturnType<typeof useAdminAction>["state"]) {
  return state.status === "error" ? state.message : undefined;
}

/** Anotar (o corregir) el número de comprobante de una orden cobrada. */
function InvoiceOrderForm({
  orderId,
  current,
  action,
}: {
  orderId: string;
  current: string | null;
  action: (input: { orderId: string; invoiceNumber: string }) => Promise<ActionResult<null>>;
}) {
  const { state, run } = useAdminAction();
  const [invoiceNumber, setInvoiceNumber] = useState(current ?? "");
  return (
    <ConfirmDialog
      trigger={
        <Button variant={current ? "secondary" : "primary"} size="lg" className="w-full sm:w-auto">
          {current ? "Corregir comprobante" : "Marcar como facturada"}
        </Button>
      }
      title={current ? "Corregir el comprobante" : "Marcar como facturada"}
      description={
        current ? `Hoy dice ${current}.` : "Anotá el número del comprobante que emitiste."
      }
      confirmLabel="Guardar"
      confirmDisabled={!invoiceNumber.trim() || invoiceNumber.trim() === current}
      pending={state.status === "pending"}
      error={errorOf(state)}
      onConfirm={async () => Boolean((await run(() => action({ orderId, invoiceNumber })))?.ok)}
    >
      <TextField
        label="Número de comprobante"
        value={invoiceNumber}
        onChange={setInvoiceNumber}
        maxLength={60}
        autoComplete="off"
      />
    </ConfirmDialog>
  );
}

/** Motivo de una devolución ya hecha en Mercado Pago. */
function RefundReasonFormForm({
  orderId,
  current,
  action,
}: {
  orderId: string;
  current: RefundReason | null;
  action: (input: { orderId: string; reason: RefundReason }) => Promise<ActionResult<null>>;
}) {
  const { state, run } = useAdminAction();
  const [reason, setReason] = useState<RefundReason | "">(current ?? "");
  return (
    <ConfirmDialog
      trigger={
        <Button variant="secondary" size="lg" className="w-full sm:w-auto">
          {current ? "Cambiar motivo de la devolución" : "Anotar motivo de la devolución"}
        </Button>
      }
      title="Motivo de la devolución"
      confirmLabel="Guardar"
      confirmDisabled={!reason || reason === current}
      pending={state.status === "pending"}
      error={errorOf(state)}
      onConfirm={async () => {
        if (!reason) return false;
        return Boolean((await run(() => action({ orderId, reason })))?.ok);
      }}
    >
      <SelectField
        label="Motivo"
        value={reason}
        onChange={(value) => setReason(value as RefundReason)}
        placeholder="Elegí un motivo"
        options={REFUND_REASONS.map((value) => ({ value, label: REFUND_REASON_LABELS[value] }))}
      />
    </ConfirmDialog>
  );
}

/** Marcar resuelto un pago con problemas, contando qué se hizo. */
function ResolveIssueForm({
  issueId,
  action,
}: {
  issueId: string;
  action: (input: { issueId: string; note: string }) => Promise<ActionResult<null>>;
}) {
  const { state, run } = useAdminAction();
  const [note, setNote] = useState("");
  return (
    <ConfirmDialog
      trigger={
        <Button variant="secondary" size="md">
          Marcar resuelto
        </Button>
      }
      title="Marcar el caso como resuelto"
      description="Contá qué hiciste (por ejemplo, si devolviste en Mercado Pago). Queda en el registro."
      confirmLabel="Marcar resuelto"
      confirmDisabled={!note.trim()}
      pending={state.status === "pending"}
      error={errorOf(state)}
      onConfirm={async () => Boolean((await run(() => action({ issueId, note })))?.ok)}
    >
      <TextAreaField label="Qué hiciste" value={note} onChange={setNote} maxLength={1000} />
    </ConfirmDialog>
  );
}

/** Aprobar o rechazar un pedido de arrepentimiento. */
function ResolveWithdrawalForm({
  withdrawalId,
  hasOrder,
  cancellation = false,
  action,
}: {
  withdrawalId: string;
  hasOrder: boolean;
  /** Pedido de baja: no hay plata que devolver ni orden que asociar. */
  cancellation?: boolean;
  action: (input: {
    withdrawalId: string;
    decision: "approved" | "rejected";
    message?: string;
  }) => Promise<ActionResult<null>>;
}) {
  const approve = useAdminAction();
  const reject = useAdminAction();
  const [approveMessage, setApproveMessage] = useState("");
  const [rejectMessage, setRejectMessage] = useState("");
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <ConfirmDialog
        trigger={
          <Button
            variant="primary"
            size="lg"
            className="w-full sm:w-auto"
            disabled={!hasOrder && !cancellation}
          >
            Aprobar
          </Button>
        }
        title={cancellation ? "Confirmar la baja" : "Aprobar el arrepentimiento"}
        description={
          cancellation
            ? "Se hace la baja en el momento y no se puede deshacer. Le llega la constancia por email."
            : "Le avisamos a la persona por email. Acordate: la devolución la hacés vos desde el panel de Mercado Pago. Cuando Mercado Pago la informe, la orden pasa a devuelta y el aviso deja de publicarse."
        }
        confirmLabel="Aprobar"
        pending={approve.state.status === "pending"}
        error={errorOf(approve.state)}
        onConfirm={async () =>
          Boolean(
            (
              await approve.run(() =>
                action({ withdrawalId, decision: "approved", message: approveMessage }),
              )
            )?.ok,
          )
        }
      >
        <TextAreaField
          label="Mensaje para la persona"
          value={approveMessage}
          onChange={setApproveMessage}
          optional
          maxLength={1000}
        />
      </ConfirmDialog>
      <ConfirmDialog
        trigger={
          <Button variant="danger" size="lg" className="w-full sm:w-auto">
            Rechazar
          </Button>
        }
        title={cancellation ? "Rechazar el pedido de baja" : "Rechazar el arrepentimiento"}
        description="Le avisamos a la persona por email, con tu mensaje."
        confirmLabel="Rechazar"
        danger
        confirmDisabled={!rejectMessage.trim()}
        pending={reject.state.status === "pending"}
        error={errorOf(reject.state)}
        onConfirm={async () =>
          Boolean(
            (
              await reject.run(() =>
                action({ withdrawalId, decision: "rejected", message: rejectMessage }),
              )
            )?.ok,
          )
        }
      >
        <TextAreaField
          label="Por qué no corresponde"
          hint="Va en el email."
          value={rejectMessage}
          onChange={setRejectMessage}
          maxLength={1000}
        />
      </ConfirmDialog>
    </div>
  );
}

export const InvoiceOrder = withDraftReset(InvoiceOrderForm);
export const RefundReasonForm = withDraftReset(RefundReasonFormForm);
export const ResolveIssue = withDraftReset(ResolveIssueForm);
export const ResolveWithdrawal = withDraftReset(ResolveWithdrawalForm);

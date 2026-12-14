"use client";

import { useState } from "react";
import { CheckboxRow, SelectField, TextField } from "@/components/publish/form-controls";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/modules/auth/guards";
import {
  IDENTITY_KIND_LABELS,
  REJECTION_REASON_LABELS,
  REJECTION_REASONS,
  type RejectionReason,
} from "@/modules/moderation/labels";
import { ConfirmDialog, withDraftReset } from "./confirm-dialog";
import { TextAreaField } from "./fields";
import { useAdminAction } from "./use-admin-action";

type IdentityKind = "phone" | "dni" | "email";

const REASON_OPTIONS = REJECTION_REASONS.map((value) => ({
  value,
  label: REJECTION_REASON_LABELS[value],
}));

function errorOf(state: ReturnType<typeof useAdminAction>["state"]) {
  return state.status === "error" ? state.message : undefined;
}

/** "Ocultar y revisar" (la pausa de admin): saca el aviso del catálogo y lo manda a la cola. */
function HoldListingForm({
  listingId,
  action,
}: {
  listingId: string;
  action: (input: { listingId: string; note: string }) => Promise<ActionResult<null>>;
}) {
  const { state, run } = useAdminAction();
  const [note, setNote] = useState("");
  return (
    <ConfirmDialog
      trigger={
        <Button variant="secondary" size="lg" className="w-full sm:w-auto">
          Ocultar y revisar
        </Button>
      }
      title="Ocultar y mandar a revisión"
      description="Sale del catálogo ya y entra a la cola. El dueño recibe un email y no lo puede volver a publicar por su cuenta. Si lo aprobás, recupera el tiempo que estuvo oculto."
      confirmLabel="Ocultar"
      confirmDisabled={!note.trim()}
      pending={state.status === "pending"}
      error={errorOf(state)}
      onConfirm={async () => Boolean((await run(() => action({ listingId, note })))?.ok)}
    >
      <TextAreaField
        label="Por qué lo mandás a revisión"
        hint="Lo ve solo admin."
        value={note}
        onChange={setNote}
        maxLength={1000}
      />
    </ConfirmDialog>
  );
}

/** Suspender una cuenta: corte total. Ofrece dar de baja sus avisos (tildado por defecto). */
function SuspendUserForm({
  userId,
  activeListings,
  action,
}: {
  userId: string;
  activeListings: number;
  action: (input: {
    userId: string;
    reason: string;
    rejectListings: boolean;
    rejectionReason: RejectionReason;
  }) => Promise<ActionResult<{ rejectedCodes: number[] }>>;
}) {
  const { state, run } = useAdminAction();
  const [reason, setReason] = useState("");
  const [rejectListings, setRejectListings] = useState(true);
  const [rejectionReason, setRejectionReason] = useState<RejectionReason>("other");
  return (
    <ConfirmDialog
      trigger={
        <Button variant="danger" size="lg" className="w-full sm:w-auto">
          Suspender
        </Button>
      }
      title="Suspender la cuenta"
      description="No va a poder publicar, pagar, contactar ni reportar. Se puede reactivar después."
      confirmLabel="Suspender"
      danger
      confirmDisabled={!reason.trim()}
      pending={state.status === "pending"}
      error={errorOf(state)}
      onConfirm={async () =>
        Boolean((await run(() => action({ userId, reason, rejectListings, rejectionReason })))?.ok)
      }
    >
      <TextAreaField
        label="Motivo"
        hint="Lo ve solo admin."
        value={reason}
        onChange={setReason}
        maxLength={1000}
      />
      {activeListings > 0 ? (
        <>
          <CheckboxRow
            label={`Dar de baja también sus ${activeListings} ${activeListings === 1 ? "aviso" : "avisos"}`}
            hint="Publicados, pausados, alquilados, vencidos, en revisión o esperando el pago."
            checked={rejectListings}
            onChange={setRejectListings}
          />
          {rejectListings ? (
            <SelectField
              label="Motivo de la baja"
              value={rejectionReason}
              onChange={(value) => setRejectionReason(value as RejectionReason)}
              options={REASON_OPTIONS}
            />
          ) : null}
        </>
      ) : null}
    </ConfirmDialog>
  );
}

/** Bloquear un dato de una cuenta, sin escribirlo (el DNI se bloquea sin verlo). */
function BlockFromUserForm({
  userId,
  available,
  action,
}: {
  userId: string;
  available: IdentityKind[];
  action: (input: {
    userId: string;
    kind: IdentityKind;
    reason: string;
  }) => Promise<ActionResult<{ created: boolean }>>;
}) {
  const { state, run } = useAdminAction();
  const [kind, setKind] = useState<IdentityKind | "">(available[0] ?? "");
  const [reason, setReason] = useState("");
  if (!available.length) return null;
  return (
    <ConfirmDialog
      trigger={
        <Button variant="secondary" size="lg" className="w-full sm:w-auto">
          Bloquear un dato
        </Button>
      }
      title="Bloquear un dato de la cuenta"
      description="Un aviso nuevo con ese dato, de cualquier cuenta, va a revisión antes de publicarse."
      confirmLabel="Bloquear"
      danger
      confirmDisabled={!kind || !reason.trim()}
      pending={state.status === "pending"}
      error={errorOf(state)}
      onConfirm={async () => {
        if (!kind) return false;
        return Boolean((await run(() => action({ userId, kind, reason })))?.ok);
      }}
    >
      <SelectField
        label="Qué bloquear"
        value={kind}
        onChange={(value) => setKind(value as IdentityKind)}
        options={available.map((value) => ({ value, label: IDENTITY_KIND_LABELS[value] }))}
      />
      <TextAreaField label="Motivo" value={reason} onChange={setReason} maxLength={1000} />
    </ConfirmDialog>
  );
}

/** Bloquear un teléfono, un DNI o un email escribiéndolo. */
function BlockValueFormForm({
  action,
}: {
  action: (input: {
    kind: IdentityKind;
    value: string;
    reason: string;
  }) => Promise<ActionResult<{ created: boolean }>>;
}) {
  const { state, run, reset } = useAdminAction();
  const [kind, setKind] = useState<IdentityKind>("phone");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  return (
    <ConfirmDialog
      trigger={
        <Button variant="primary" size="lg" className="w-full sm:w-auto" onClick={reset}>
          Agregar un bloqueo
        </Button>
      }
      title="Agregar un bloqueo"
      description="Un aviso nuevo con este dato va a revisión antes de publicarse. El DNI se guarda solo como huella."
      confirmLabel="Bloquear"
      danger
      confirmDisabled={!value.trim() || !reason.trim()}
      pending={state.status === "pending"}
      error={errorOf(state)}
      onConfirm={async () => {
        const result = await run(() => action({ kind, value, reason }));
        if (result?.ok) {
          setValue("");
          setReason("");
        }
        return Boolean(result?.ok);
      }}
    >
      <SelectField
        label="Qué bloquear"
        value={kind}
        onChange={(next) => setKind(next as IdentityKind)}
        options={(["phone", "dni", "email"] as const).map((option) => ({
          value: option,
          label: IDENTITY_KIND_LABELS[option],
        }))}
      />
      <TextField
        label={IDENTITY_KIND_LABELS[kind]}
        value={value}
        onChange={setValue}
        inputMode={kind === "email" ? "email" : "numeric"}
        autoComplete="off"
        maxLength={200}
      />
      <TextAreaField label="Motivo" value={reason} onChange={setReason} maxLength={1000} />
    </ConfirmDialog>
  );
}

export const HoldListing = withDraftReset(HoldListingForm);
export const SuspendUser = withDraftReset(SuspendUserForm);
export const BlockFromUser = withDraftReset(BlockFromUserForm);
export const BlockValueForm = withDraftReset(BlockValueFormForm);

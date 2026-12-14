"use client";

import { useState } from "react";
import { CheckboxRow, SelectField } from "@/components/publish/form-controls";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/modules/auth/guards";
import {
  REJECTION_REASON_LABELS,
  REJECTION_REASONS,
  type RejectionReason,
} from "@/modules/moderation/labels";
import { ConfirmDialog, withDraftReset } from "./confirm-dialog";
import { TextAreaField } from "./fields";
import { useAdminAction } from "./use-admin-action";

export type ApproveCaseInput = {
  listingId: string;
  expectedReviewStartedAt: string | null;
  reportsOutcome?: "dismissed" | "upheld";
};

export type RejectCaseInput = {
  listingId: string;
  reason: RejectionReason;
  note?: string;
  ownerMessage?: string;
  full?: {
    suspend: boolean;
    blockPhone: boolean;
    blockDni: boolean;
    rejectOtherListings: boolean;
  } | null;
};

const REASON_OPTIONS = REJECTION_REASONS.map((value) => ({
  value,
  label: REJECTION_REASON_LABELS[value],
}));

type CaseInfo = {
  listingId: string;
  reviewStartedAt: string | null;
  fromReports: boolean;
  neverPublished: boolean;
  /** Se ve en el sitio (o está pausado): aprobar solo lo saca de la cola. */
  published: boolean;
  /** Se puede ofrecer la baja completa (hay dueño y no es admin). */
  canSanction: boolean;
  owner: {
    hasPhone: boolean;
    hasDni: boolean;
    sharedPhoneAccounts: number;
    sharedDniAccounts: number;
    otherListings: number;
  } | null;
};

/** Aprobar. En un caso por reportes se elige qué pasa con los reportes. */
function ApproveCaseForm({
  info,
  action,
}: {
  info: CaseInfo;
  action: (input: ApproveCaseInput) => Promise<ActionResult<{ status: string }>>;
}) {
  const { state, run } = useAdminAction();
  const [outcome, setOutcome] = useState<"dismissed" | "upheld">("dismissed");
  return (
    <ConfirmDialog
      trigger={
        <Button variant="primary" size="lg" className="w-full sm:w-auto">
          {info.published ? "Está bien" : "Aprobar"}
        </Button>
      }
      title={info.published ? "¿Está todo bien?" : "¿Aprobar el aviso?"}
      description={
        info.published
          ? "Sigue publicado y sale de la cola. No le avisamos al dueño."
          : info.neverPublished
            ? "Queda listo para publicarse. Le mandamos al dueño un email con el enlace."
            : "Vuelve a publicarse y recupera el tiempo que estuvo oculto. Le avisamos al dueño."
      }
      confirmLabel={info.published ? "Está bien" : "Aprobar"}
      pending={state.status === "pending"}
      error={state.status === "error" ? state.message : undefined}
      onConfirm={async () => {
        const result = await run(() =>
          action({
            listingId: info.listingId,
            expectedReviewStartedAt: info.reviewStartedAt,
            reportsOutcome: info.fromReports ? outcome : undefined,
          }),
        );
        return Boolean(result?.ok);
      }}
    >
      {info.fromReports ? (
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 font-medium text-text">¿Qué pasa con los reportes?</legend>
          <label className="flex min-h-11 items-center gap-3 text-text">
            <input
              type="radio"
              name="reports-outcome"
              checked={outcome === "dismissed"}
              onChange={() => setOutcome("dismissed")}
              className="size-5 accent-primary"
            />
            No tenían razón: se descartan
          </label>
          <label className="flex min-h-11 items-center gap-3 text-text">
            <input
              type="radio"
              name="reports-outcome"
              checked={outcome === "upheld"}
              onChange={() => setOutcome("upheld")}
              className="size-5 accent-primary"
            />
            Tenían razón y el dueño ya lo corrigió
          </label>
        </fieldset>
      ) : null}
    </ConfirmDialog>
  );
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * Rechazar o dar de baja, con motivo, nota interna y mensaje opcional para el dueño. La baja
 * completa (suspender, bloquear y dar de baja lo demás) va en el mismo paso.
 */
function RejectCaseForm({
  info,
  action,
  label = "Rechazar",
}: {
  info: CaseInfo;
  action: (
    input: RejectCaseInput,
  ) => Promise<ActionResult<{ rejectedCodes: number[]; suspended: boolean }>>;
  label?: string;
}) {
  const { state, run } = useAdminAction();
  const [reason, setReason] = useState<RejectionReason | "">("");
  const [note, setNote] = useState("");
  const [ownerMessage, setOwnerMessage] = useState("");
  const [full, setFull] = useState(false);
  const [suspend, setSuspend] = useState(true);
  const [blockPhone, setBlockPhone] = useState(true);
  const [blockDni, setBlockDni] = useState(true);
  const [rejectOthers, setRejectOthers] = useState(true);
  const owner = info.owner;

  return (
    <ConfirmDialog
      trigger={
        <Button variant="danger" size="lg" className="w-full sm:w-auto">
          {label}
        </Button>
      }
      title={info.neverPublished ? "Rechazar el aviso" : "Dar de baja el aviso"}
      description="El dueño recibe un email con el motivo. No se puede deshacer."
      confirmLabel={full ? "Dar de baja y sancionar" : label}
      danger
      confirmDisabled={!reason}
      pending={state.status === "pending"}
      error={state.status === "error" ? (state.fieldErrors?.reason ?? state.message) : undefined}
      onConfirm={async () => {
        if (!reason) return false;
        const result = await run(() =>
          action({
            listingId: info.listingId,
            reason,
            note,
            ownerMessage,
            full:
              full && info.canSanction
                ? { suspend, blockPhone, blockDni, rejectOtherListings: rejectOthers }
                : null,
          }),
        );
        return Boolean(result?.ok);
      }}
    >
      <SelectField
        label="Motivo"
        value={reason}
        onChange={(value) => setReason(value as RejectionReason)}
        options={REASON_OPTIONS}
        placeholder="Elegí un motivo"
      />
      <TextAreaField
        label="Mensaje para el dueño"
        hint="Va en el email, debajo del motivo."
        value={ownerMessage}
        onChange={setOwnerMessage}
        optional
        maxLength={1000}
      />
      <TextAreaField
        label="Nota interna"
        hint="La ve solo admin."
        value={note}
        onChange={setNote}
        optional
        maxLength={2000}
      />
      {info.canSanction && owner ? (
        <div className="flex flex-col gap-1 rounded-xl border border-border p-3">
          <CheckboxRow
            label="Además, sancionar la cuenta"
            hint="Para inmobiliarias y estafas."
            checked={full}
            onChange={setFull}
          />
          {full ? (
            <div className="flex flex-col gap-1 pl-8">
              <CheckboxRow label="Suspender la cuenta" checked={suspend} onChange={setSuspend} />
              {owner.hasPhone ? (
                <CheckboxRow
                  label="Bloquear su teléfono"
                  hint={`${plural(owner.sharedPhoneAccounts, "otra cuenta usa", "otras cuentas usan")} este teléfono.`}
                  checked={blockPhone}
                  onChange={setBlockPhone}
                />
              ) : null}
              {owner.hasDni ? (
                <CheckboxRow
                  label="Bloquear su DNI"
                  hint={`${plural(owner.sharedDniAccounts, "otra cuenta usa", "otras cuentas usan")} este DNI.`}
                  checked={blockDni}
                  onChange={setBlockDni}
                />
              ) : null}
              {owner.otherListings > 0 ? (
                <CheckboxRow
                  label={`Dar de baja sus otros ${plural(owner.otherListings, "aviso", "avisos")}`}
                  checked={rejectOthers}
                  onChange={setRejectOthers}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </ConfirmDialog>
  );
}

export const ApproveCase = withDraftReset(ApproveCaseForm);
export const RejectCase = withDraftReset(RejectCaseForm);

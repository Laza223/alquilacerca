"use client";

import { useState } from "react";
import { CheckboxRow, SelectField, TextField } from "@/components/publish/form-controls";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/modules/auth/guards";
import type { SettingItem } from "@/modules/settings/admin";
import {
  changeSeverity,
  formatSettingValue,
  inputUnitLabel,
  validateSettingValue,
} from "@/modules/settings/admin-meta";
import {
  constraintMessage,
  draftFromValue,
  valueFromDraft,
  type SettingDraft,
} from "@/modules/settings/schema-introspect";
import { ConfirmDialog, withDraftReset } from "./confirm-dialog";
import { TextAreaField } from "./fields";
import { useAdminAction } from "./use-admin-action";

export type SettingItemView = Omit<SettingItem, "updatedAt"> & {
  updatedAt: string | null;
  /** Fecha ya formateada en hora de Buenos Aires. */
  updatedAtLabel: string | null;
};

export type UpdateSettingCall = (input: {
  key: string;
  value: unknown;
  expectedUpdatedAt: string | null;
}) => Promise<ActionResult<{ key: string; updatedAt: string }>>;

const SEVERITY_TEXT = {
  zero: "Este cambio lleva el valor a cero (o vacía la lista). Puede dejar sin funcionar algo del sitio.",
  tenfold:
    "Este cambio multiplica o divide el valor por 10 o más. Revisá que no sea un error de tipeo.",
} as const;

/** Control de edición de una clave, según lo que deduce `inferControl` de su esquema. */
function SettingFields({
  item,
  draft,
  onChange,
  error,
}: {
  item: SettingItemView;
  draft: SettingDraft;
  onChange: (draft: SettingDraft) => void;
  error?: string;
}) {
  const control = item.control;
  const suffix = inputUnitLabel(item.unit);
  const label = suffix ? `${item.label} (${suffix})` : item.label;
  const hint = error ? undefined : constraintMessage(control);
  const setMain = (main: string) => onChange({ ...draft, main });

  switch (control.kind) {
    case "integer":
    case "percent":
    case "bytes":
    case "decimal":
      return (
        <TextField
          label={label}
          value={draft.main}
          onChange={setMain}
          inputMode={control.kind === "integer" ? "numeric" : "decimal"}
          hint={hint}
          error={error}
        />
      );
    case "text_list":
      return (
        <TextAreaField
          label={item.label}
          value={draft.main}
          onChange={setMain}
          rows={6}
          hint={error ? undefined : "Una por línea, o separadas por coma."}
          error={error}
        />
      );
    case "number_list":
      return (
        <TextField
          label={label}
          value={draft.main}
          onChange={setMain}
          inputMode="numeric"
          hint={error ? undefined : `Separados por coma. ${constraintMessage(control)}`}
          error={error}
        />
      );
    case "rate_window":
      return (
        <div className="flex flex-col gap-4">
          <TextField
            label="Cantidad máxima"
            value={draft.main}
            onChange={setMain}
            inputMode="numeric"
            error={error}
          />
          <TextField
            label="Ventana (en minutos)"
            value={draft.second}
            onChange={(second) => onChange({ ...draft, second })}
            inputMode="numeric"
            hint="Por ejemplo, 60 es una hora y 1440 es un día."
          />
        </div>
      );
    case "boolean":
      return (
        <SelectField
          label={item.label}
          value={draft.main}
          onChange={setMain}
          options={[
            { value: "true", label: "Sí" },
            { value: "false", label: "No" },
          ]}
          error={error}
        />
      );
    case "text":
      return <TextField label={item.label} value={draft.main} onChange={setMain} error={error} />;
    case "fallback":
      return (
        <TextAreaField
          label={item.label}
          value={draft.main}
          onChange={setMain}
          rows={4}
          hint="Valor en formato JSON."
          error={error}
        />
      );
  }
}

/** Botón y diálogo para cambiar (o cargar) una configuración. */
function SettingEditorForm({ item, action }: { item: SettingItemView; action: UpdateSettingCall }) {
  const { state, run } = useAdminAction();
  const [draft, setDraft] = useState<SettingDraft>(() =>
    draftFromValue(item.control, item.loaded && !item.invalid ? item.value : null),
  );
  const [touched, setTouched] = useState(false);
  const [understood, setUnderstood] = useState(false);

  const parsed = valueFromDraft(item.control, draft);
  const checked = parsed.ok ? validateSettingValue(item.key, parsed.value) : parsed;
  const value = checked.ok ? checked.value : undefined;
  const clientError = checked.ok ? undefined : checked.message;
  const hasBefore = item.loaded && !item.invalid;
  const severity = checked.ok && hasBefore ? changeSeverity(item.value, value) : null;
  const unchanged =
    checked.ok &&
    hasBefore &&
    formatSettingValue(item.unit, item.value) === formatSettingValue(item.unit, value);
  const serverFieldError = state.status === "error" ? state.fieldErrors?.value : undefined;
  const fieldError = serverFieldError ?? (touched ? clientError : undefined);

  return (
    <ConfirmDialog
      trigger={
        <Button
          variant={item.loaded ? "secondary" : "primary"}
          size="md"
          className="w-full sm:w-auto"
        >
          {item.loaded ? "Cambiar" : "Cargar"}
        </Button>
      }
      title={item.loaded ? `Cambiar: ${item.label}` : `Cargar: ${item.label}`}
      description={item.description}
      confirmLabel="Guardar cambio"
      danger={severity !== null}
      confirmDisabled={!checked.ok || Boolean(unchanged) || (severity !== null && !understood)}
      pending={state.status === "pending"}
      error={state.status === "error" && !serverFieldError ? state.message : undefined}
      onConfirm={async () => {
        if (!checked.ok) {
          setTouched(true);
          return false;
        }
        const result = await run(() =>
          action({ key: item.key, value, expectedUpdatedAt: item.updatedAt }),
        );
        return Boolean(result?.ok);
      }}
    >
      <SettingFields
        item={item}
        draft={draft}
        onChange={(next) => {
          setDraft(next);
          setTouched(true);
          setUnderstood(false);
        }}
        error={fieldError}
      />
      {checked.ok && !unchanged ? (
        <p className="rounded-lg bg-surface px-3 py-2 type-body text-text tabular-nums">
          <span className="text-text-muted">Antes:</span>{" "}
          {hasBefore ? formatSettingValue(item.unit, item.value) : "Sin cargar"}
          {" → "}
          <span className="text-text-muted">Después:</span>{" "}
          <strong>{formatSettingValue(item.unit, value)}</strong>
        </p>
      ) : null}
      {severity ? (
        <div className="flex flex-col gap-1 rounded-lg bg-warning-tint px-3 py-2 text-warning-text">
          <p role="alert" className="font-semibold">
            {SEVERITY_TEXT[severity]}
          </p>
          <CheckboxRow
            label="Sí, quiero hacer este cambio"
            checked={understood}
            onChange={setUnderstood}
          />
        </div>
      ) : null}
    </ConfirmDialog>
  );
}

export const SettingEditor = withDraftReset(SettingEditorForm);

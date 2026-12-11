"use client";

import { useCallback, useId } from "react";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import {
  ADJUSTMENT_INDEX_LABELS,
  ADJUSTMENT_INDEXES,
  GUARANTEE_LABELS,
  GUARANTEES,
  type AdjustmentIndex,
  type CURRENCIES,
  type Guarantee,
} from "@/modules/listings/labels";
import {
  ADJUSTMENT_MONTH_CHOICES,
  ADVANCE_MONTH_CHOICES,
  CONTRACT_MONTH_CHOICES,
  DEPOSIT_MONTH_CHOICES,
} from "@/modules/listings/validation";
import { ChoiceChips, MultiChoiceChips, NumberChoiceChips, type ChipOption } from "../choice-chips";
import { FieldShell, MoneyField } from "../form-controls";
import { usePublishFlow } from "../publish-flow";
import { StepFrame } from "../step-frame";
import { useStepForm } from "../use-step-form";

export type ConditionsValues = {
  priceAmount: number | null;
  priceCurrency: "ARS" | "USD";
  expensesAmount: number | null;
  noExpenses: boolean;
  guarantees: Guarantee[];
  availableFrom: string | null;
  adjustmentMonths: number | null;
  adjustmentIndex: AdjustmentIndex | null;
  contractMonths: number | null;
  depositMonths: number | null;
  advanceMonths: number | null;
};

const CURRENCY_OPTIONS: ChipOption<(typeof CURRENCIES)[number]>[] = [
  { value: "ARS", label: "Pesos" },
  { value: "USD", label: "Dólares" },
];

const monthsLabel = (value: number) =>
  value === 1 ? "1 mes" : `${String(value).replace(".", ",")} meses`;

const months = (values: readonly number[], zeroLabel?: string): ChipOption<number>[] =>
  values.map((value) => ({
    value,
    label: value === 0 && zeroLabel ? zeroLabel : monthsLabel(value),
  }));

/** Hoy en Buenos Aires, como "AAAA-MM-DD", para el mínimo del calendario. */
function todayInBuenosAires(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(
    new Date(),
  );
}

/** P-24: precio, expensas, garantías, disponibilidad, ajuste, duración y costo de ingreso. */
export function ConditionsStep({
  listingId,
  propertyType,
  initial,
}: {
  listingId: string;
  propertyType: string;
  initial: ConditionsValues;
}) {
  const flow = usePublishFlow();
  const save = useCallback(
    (values: ConditionsValues, confirmReview: boolean) =>
      flow.saveStep("conditions", values, confirmReview),
    [flow],
  );
  const form = useStepForm<ConditionsValues>({
    listingId,
    step: "conditions",
    propertyType,
    initial,
    save,
  });
  const { values, update, errors } = form;
  const dateId = useId();
  const pricePrefix = values.priceCurrency === "USD" ? "US$" : "$";

  return (
    <StepFrame
      step="conditions"
      title="Precio y condiciones"
      backHref="/publicar/caracteristicas"
      offline={form.offline}
      formError={errors._form}
      primary={{
        label: "Guardar y subir fotos",
        onClick: () => void form.submit(),
        pending: form.pending,
      }}
    >
      <ChoiceChips
        legend="Moneda"
        options={CURRENCY_OPTIONS}
        value={values.priceCurrency}
        onChange={(priceCurrency) => priceCurrency && update({ priceCurrency })}
      />
      <MoneyField
        label="Precio por mes"
        prefix={pricePrefix}
        value={values.priceAmount}
        onChange={(priceAmount) => update({ priceAmount })}
        error={errors.priceAmount}
      />
      <div className="flex flex-col gap-3">
        <MoneyField
          label="Expensas por mes"
          prefix="$"
          value={values.expensesAmount}
          disabled={values.noExpenses}
          onChange={(expensesAmount) => update({ expensesAmount })}
          error={errors.expensesAmount}
        />
        <div>
          <Chip
            selected={values.noExpenses}
            onClick={() =>
              update(
                values.noExpenses
                  ? { noExpenses: false }
                  : { noExpenses: true, expensesAmount: null },
              )
            }
          >
            Sin expensas
          </Chip>
        </div>
      </div>
      <MultiChoiceChips
        legend="Garantías que aceptás"
        options={GUARANTEES.map((value) => ({ value, label: GUARANTEE_LABELS[value] }))}
        values={values.guarantees}
        onChange={(guarantees) => update({ guarantees })}
        error={errors.guarantees}
      />
      <div className="flex flex-col gap-3">
        <ChoiceChips
          legend="Disponible"
          options={[
            { value: "now", label: "Ya" },
            { value: "date", label: "Desde una fecha" },
          ]}
          value={values.availableFrom === null ? "now" : "date"}
          onChange={(choice) =>
            update({ availableFrom: choice === "date" ? todayInBuenosAires() : null })
          }
        />
        {values.availableFrom !== null ? (
          <FieldShell id={dateId} label="Desde" error={errors.availableFrom}>
            <Input
              id={dateId}
              type="date"
              min={todayInBuenosAires()}
              value={values.availableFrom}
              onChange={(event) => update({ availableFrom: event.target.value || null })}
              aria-invalid={errors.availableFrom ? true : undefined}
            />
          </FieldShell>
        ) : null}
      </div>
      <NumberChoiceChips
        legend="Ajuste cada"
        optional
        options={months(ADJUSTMENT_MONTH_CHOICES)}
        value={values.adjustmentMonths}
        onChange={(adjustmentMonths) => update({ adjustmentMonths })}
        error={errors.adjustmentMonths}
      />
      <ChoiceChips
        legend="Índice de ajuste"
        optional
        options={ADJUSTMENT_INDEXES.map((value) => ({
          value,
          label: ADJUSTMENT_INDEX_LABELS[value],
        }))}
        value={values.adjustmentIndex}
        onChange={(adjustmentIndex) => update({ adjustmentIndex })}
        error={errors.adjustmentIndex}
      />
      <NumberChoiceChips
        legend="Duración del contrato"
        optional
        options={months(CONTRACT_MONTH_CHOICES)}
        value={values.contractMonths}
        onChange={(contractMonths) => update({ contractMonths })}
        error={errors.contractMonths}
      />
      <NumberChoiceChips
        legend="Meses de depósito"
        optional
        decimal
        options={months(DEPOSIT_MONTH_CHOICES, "Sin depósito")}
        value={values.depositMonths}
        onChange={(depositMonths) => update({ depositMonths })}
        error={errors.depositMonths}
      />
      <NumberChoiceChips
        legend="Meses de adelanto"
        optional
        options={months(ADVANCE_MONTH_CHOICES, "Sin adelanto")}
        value={values.advanceMonths}
        onChange={(advanceMonths) => update({ advanceMonths })}
        error={errors.advanceMonths}
      />
    </StepFrame>
  );
}

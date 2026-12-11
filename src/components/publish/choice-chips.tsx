"use client";

import { useState } from "react";
import type * as React from "react";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";

export type ChipOption<T> = { value: T; label: string; icon?: React.ReactNode };

type GroupShellProps = {
  legend: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  /** Lo que va debajo de los chips y arriba del error (por ejemplo, el campo de "Otro"). */
  extra?: React.ReactNode;
  children: React.ReactNode;
};

function GroupShell({ legend, hint, error, optional, extra, children }: GroupShellProps) {
  return (
    <fieldset className="flex flex-col gap-2" aria-invalid={error ? true : undefined}>
      <legend className="mb-2 font-medium text-text">
        {legend}
        {optional ? <span className="font-normal text-text-muted"> (opcional)</span> : null}
      </legend>
      {hint ? <p className="-mt-1 type-small text-text-muted">{hint}</p> : null}
      <div className="flex flex-wrap gap-2">{children}</div>
      {extra}
      {error ? (
        <p role="alert" className="type-small text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

/**
 * Elegir una opción con chips. Si es opcional, tocar la elegida la desmarca.
 */
export function ChoiceChips<T extends string | number | boolean>({
  legend,
  hint,
  options,
  value,
  onChange,
  error,
  optional = false,
}: {
  legend: string;
  hint?: string;
  options: readonly ChipOption<T>[];
  value: T | null;
  onChange: (value: T | null) => void;
  error?: string;
  optional?: boolean;
}) {
  return (
    <GroupShell legend={legend} hint={hint} error={error} optional={optional}>
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <Chip
            key={String(option.value)}
            selected={selected}
            onClick={() => onChange(selected && optional ? null : option.value)}
          >
            {option.icon}
            {option.label}
          </Chip>
        );
      })}
    </GroupShell>
  );
}

/** "1,5" o "1.5" → 1.5. Vacío o a medio escribir ("1,") → null. */
function parseOtherNumber(text: string): number | null {
  const normalized = text.replace(",", ".");
  return /^\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : null;
}

/** Solo dígitos y, si se admiten decimales, un único separador. */
function cleanOtherText(text: string, decimal: boolean): string {
  const pattern = decimal ? /[^\d.,]/g : /\D/g;
  const kept = text.replace(pattern, "");
  if (!decimal) return kept;
  const separator = kept.search(/[.,]/);
  return separator < 0
    ? kept
    : kept.slice(0, separator + 1) + kept.slice(separator + 1).replace(/[.,]/g, "");
}

const formatOtherNumber = (value: number) => String(value).replace(".", ",");

/**
 * Elegir un número con atajos y, además, un "Otro" que abre un campo para escribir cualquier valor
 * (los botones solos dejaban afuera, por ejemplo, 3 meses de adelanto). El tope lo pone el esquema
 * del servidor y el error vuelve debajo, como en los demás campos. Si es opcional, tocar el chip
 * elegido lo desmarca.
 */
export function NumberChoiceChips({
  legend,
  hint,
  options,
  value,
  onChange,
  error,
  optional = false,
  decimal = false,
  unit = "meses",
}: {
  legend: string;
  hint?: string;
  options: readonly ChipOption<number>[];
  value: number | null;
  onChange: (value: number | null) => void;
  error?: string;
  optional?: boolean;
  /** Admite medios (1,5). Si no, solo enteros. */
  decimal?: boolean;
  unit?: string;
}) {
  const isCustom = value !== null && !options.some((option) => option.value === value);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(value !== null && isCustom ? formatOtherNumber(value) : "");
  const showOther = isCustom || open;

  return (
    <GroupShell
      legend={legend}
      hint={hint}
      error={error}
      optional={optional}
      extra={
        showOther ? (
          <div className="flex items-center gap-2">
            <Input
              inputMode={decimal ? "decimal" : "numeric"}
              autoComplete="off"
              maxLength={5}
              className="w-28 tabular-nums"
              placeholder="Ej.: 3"
              aria-label={`${legend}: otro valor en ${unit}`}
              aria-invalid={error ? true : undefined}
              value={text}
              onChange={(event) => {
                const next = cleanOtherText(event.target.value, decimal);
                setText(next);
                onChange(parseOtherNumber(next));
              }}
            />
            <span className="text-text-muted">{unit}</span>
          </div>
        ) : null
      }
    >
      {options.map((option) => {
        // Con "Otro" abierto, el valor es el que se escribe: un atajo igual no se marca también.
        const selected = !showOther && value === option.value;
        return (
          <Chip
            key={String(option.value)}
            selected={selected}
            onClick={() => {
              setOpen(false);
              setText("");
              onChange(selected && optional ? null : option.value);
            }}
          >
            {option.label}
          </Chip>
        );
      })}
      <Chip
        selected={showOther}
        onClick={() => {
          if (showOther) {
            setOpen(false);
            setText("");
            onChange(null);
          } else {
            setOpen(true);
            onChange(null);
          }
        }}
      >
        Otro
      </Chip>
    </GroupShell>
  );
}

/** Elegir varias opciones con chips. */
export function MultiChoiceChips<T extends string>({
  legend,
  hint,
  options,
  values,
  onChange,
  error,
}: {
  legend: string;
  hint?: string;
  options: readonly ChipOption<T>[];
  values: readonly T[];
  onChange: (values: T[]) => void;
  error?: string;
}) {
  return (
    <GroupShell legend={legend} hint={hint} error={error}>
      {options.map((option) => {
        const selected = values.includes(option.value);
        return (
          <Chip
            key={option.value}
            selected={selected}
            onClick={() =>
              onChange(
                selected
                  ? values.filter((value) => value !== option.value)
                  : [...values, option.value],
              )
            }
          >
            {option.icon}
            {option.label}
          </Chip>
        );
      })}
    </GroupShell>
  );
}

const YES_NO: readonly ChipOption<boolean>[] = [
  { value: true, label: "Sí" },
  { value: false, label: "No" },
];

export function YesNoChips({
  legend,
  value,
  onChange,
  error,
}: {
  legend: string;
  value: boolean | null;
  onChange: (value: boolean) => void;
  error?: string;
}) {
  return (
    <ChoiceChips
      legend={legend}
      options={YES_NO}
      value={value}
      onChange={(next) => next !== null && onChange(next)}
      error={error}
    />
  );
}

"use client";

import type * as React from "react";
import { Chip } from "@/components/ui/chip";

export type ChipOption<T> = { value: T; label: string; icon?: React.ReactNode };

type GroupShellProps = {
  legend: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  children: React.ReactNode;
};

function GroupShell({ legend, hint, error, optional, children }: GroupShellProps) {
  return (
    <fieldset className="flex flex-col gap-2" aria-invalid={error ? true : undefined}>
      <legend className="mb-2 font-medium text-text">
        {legend}
        {optional ? <span className="font-normal text-text-muted"> (opcional)</span> : null}
      </legend>
      {hint ? <p className="-mt-1 type-small text-text-muted">{hint}</p> : null}
      <div className="flex flex-wrap gap-2">{children}</div>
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

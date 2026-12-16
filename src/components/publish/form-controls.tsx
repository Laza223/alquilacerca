"use client";

import { cn } from "cn";
import { useId } from "react";
import type * as React from "react";
import { Input } from "@/components/ui/input";
import { parseMoneyInput } from "@/lib/money";

function groupThousands(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

type FieldShellProps = {
  id: string;
  label: string;
  hint?: React.ReactNode;
  error?: string;
  optional?: boolean;
  children: React.ReactNode;
};

/** Campo de DESIGN.md: etiqueta arriba, ayuda y error abajo. */
export function FieldShell({ id, label, hint, error, optional, children }: FieldShellProps) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-medium text-text">
        {label}
        {optional ? <span className="font-normal text-text-muted"> (opcional)</span> : null}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="type-small text-text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="type-small text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function describedBy(id: string, hint: unknown, error: unknown) {
  return (
    [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") ||
    undefined
  );
}

/** Monto en enteros que se formatea con puntos mientras se escribe ("450.000"). */
export function MoneyField({
  label,
  value,
  onChange,
  prefix,
  hint,
  error,
  optional,
  disabled,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  prefix: string;
  hint?: React.ReactNode;
  error?: string;
  optional?: boolean;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional}>
      <div className="relative">
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-text-muted tabular-nums"
        >
          {prefix}
        </span>
        <Input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          disabled={disabled}
          className={cn("tabular-nums", prefix.length > 1 ? "pl-12" : "pl-7")}
          value={value === null ? "" : groupThousands(value)}
          onChange={(event) => onChange(parseMoneyInput(event.target.value))}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
        />
      </div>
    </FieldShell>
  );
}

export function TextField({
  label,
  value,
  onChange,
  hint,
  error,
  optional,
  maxLength,
  inputMode,
  autoComplete,
  placeholder,
  name,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: React.ReactNode;
  error?: string;
  optional?: boolean;
  maxLength?: number;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  autoComplete?: string;
  placeholder?: string;
  name?: string;
}) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional}>
      <Input
        id={id}
        name={name}
        value={value}
        maxLength={maxLength}
        inputMode={inputMode}
        autoComplete={autoComplete}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
      />
    </FieldShell>
  );
}

/** Casilla con su texto, toda la fila se toca (44 de alto como mínimo). */
export function CheckboxRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-3 text-text">
        <input
          id={id}
          type="checkbox"
          autoComplete="off"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          className="size-5 shrink-0 cursor-pointer accent-primary"
          aria-describedby={hint ? `${id}-hint` : undefined}
        />
        {label}
      </label>
      {hint ? (
        <p id={`${id}-hint`} className="pl-8 type-small text-text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Lista desplegable con el aspecto de un campo. */
export function SelectField({
  label,
  value,
  onChange,
  options,
  placeholder,
  error,
  hint,
  optional,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
  placeholder?: string;
  error?: string;
  hint?: React.ReactNode;
  optional?: boolean;
}) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional}>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        className="h-12 w-full rounded-lg border border-border-strong bg-surface px-3 text-base text-text transition-[background-color,border-color,box-shadow] duration-150 outline-none focus-visible:border-primary focus-visible:bg-card focus-visible:ring-4 focus-visible:ring-primary/15 focus-visible:outline-none aria-invalid:border-danger"
      >
        {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

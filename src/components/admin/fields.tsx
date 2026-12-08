"use client";

import { useId } from "react";
import { FieldShell } from "@/components/publish/form-controls";

/** Texto largo con el aspecto de los campos de DESIGN.md. */
export function TextAreaField({
  label,
  value,
  onChange,
  hint,
  error,
  optional,
  maxLength,
  rows = 3,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string;
  optional?: boolean;
  maxLength?: number;
  rows?: number;
}) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional}>
      <textarea
        id={id}
        value={value}
        rows={rows}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-base text-text outline-none focus-visible:border-primary focus-visible:bg-bg focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-solid aria-invalid:border-danger"
      />
    </FieldShell>
  );
}

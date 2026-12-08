import type * as React from "react";
import { Button } from "@/components/ui/button";

/**
 * Filtros de un listado: un formulario `GET`, así cada búsqueda tiene su dirección y funciona sin
 * JavaScript.
 */
export function FilterForm({ action, children }: { action: string; children: React.ReactNode }) {
  return (
    <form
      method="get"
      action={action}
      role="search"
      className="flex flex-col gap-3 rounded-xl border border-border p-4 md:flex-row md:flex-wrap md:items-end"
    >
      {children}
      <Button type="submit" variant="secondary" size="md">
        Buscar
      </Button>
    </form>
  );
}

const fieldClass =
  "h-11 w-full rounded-lg border border-border bg-surface px-3 text-base text-text outline-none focus-visible:border-primary focus-visible:bg-bg focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-primary";

export function FilterInput({
  name,
  label,
  defaultValue,
  placeholder,
  inputMode,
  type = "text",
}: {
  name: string;
  label: string;
  defaultValue?: string;
  placeholder?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  type?: "text" | "date" | "search";
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1 md:w-56">
      <span className="type-small font-medium text-text">{label}</span>
      <input
        name={name}
        type={type}
        defaultValue={defaultValue}
        placeholder={placeholder}
        inputMode={inputMode}
        className={fieldClass}
      />
    </label>
  );
}

export function FilterSelect({
  name,
  label,
  defaultValue,
  options,
  allLabel = "Todos",
}: {
  name: string;
  label: string;
  defaultValue?: string;
  options: readonly { value: string; label: string }[];
  allLabel?: string;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1 md:w-56">
      <span className="type-small font-medium text-text">{label}</span>
      <select name={name} defaultValue={defaultValue ?? ""} className={fieldClass}>
        <option value="">{allLabel}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

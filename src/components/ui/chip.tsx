"use client";

import * as React from "react";
import { cn } from "cn";

/**
 * Chip seleccionable de DESIGN.md: 44 de alto y borde gris.
 * Seleccionado: borde petróleo y fondo petróleo suave. Usa `aria-pressed`.
 */
function Chip({
  className,
  selected = false,
  type = "button",
  ...props
}: React.ComponentProps<"button"> & { selected?: boolean }) {
  return (
    <button
      type={type}
      data-slot="chip"
      aria-pressed={selected}
      className={cn(
        "inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border border-border bg-bg px-4 text-base text-text transition-colors outline-none hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary focus-visible:outline-solid disabled:pointer-events-none disabled:opacity-50 aria-pressed:border-primary aria-pressed:bg-primary-tint aria-pressed:font-medium aria-pressed:text-primary [&_svg]:size-4 [&_svg]:shrink-0",
        className,
      )}
      {...props}
    />
  );
}

export { Chip };

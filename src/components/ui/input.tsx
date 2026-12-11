import * as React from "react";
import { cn } from "cn";

/** Campo de DESIGN.md: 48 de alto, fondo de superficie y texto de 16 como mínimo. */
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-12 w-full min-w-0 rounded-lg border border-border-strong bg-surface px-3 text-base text-text transition-[background-color,border-color,box-shadow] duration-150 outline-none placeholder:text-text-placeholder focus-visible:border-primary focus-visible:bg-card focus-visible:ring-4 focus-visible:ring-primary/15 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger",
        className,
      )}
      {...props}
    />
  );
}

export { Input };

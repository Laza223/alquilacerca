import * as React from "react";
import { cn } from "cn";

/** Campo de DESIGN.md: 48 de alto, fondo de superficie y texto de 16 como mínimo. */
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-12 w-full min-w-0 rounded-lg border border-border bg-surface px-3 text-base text-text transition-colors outline-none placeholder:text-text-muted focus-visible:border-primary focus-visible:bg-bg focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary focus-visible:outline-solid disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger",
        className,
      )}
      {...props}
    />
  );
}

export { Input };

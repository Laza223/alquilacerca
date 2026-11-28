import type * as React from "react";
import { cn } from "cn";

/** Silueta de carga: bloques grises con la forma del contenido que viene. */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn("animate-pulse rounded-lg bg-border/70", className)}
      {...props}
    />
  );
}

export { Skeleton };

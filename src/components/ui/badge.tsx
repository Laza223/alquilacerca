import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type { LaunchLabel } from "@/modules/payments/price-math";

/**
 * Etiquetas de DESIGN.md. Siempre llevan texto: nunca se comunica algo solo con color.
 * - `highlight`: ámbar. Solo "Destacado", "Más elegido" y la promo de estreno.
 * - `neutral`: gris, para borrador y pausado.
 * - `published`: petróleo, para publicado.
 * - `removed`: rojo, para dado de baja.
 */
const badgeVariants = cva(
  "inline-flex h-6 w-fit shrink-0 items-center gap-1 rounded-full border px-2.5 type-caption whitespace-nowrap [&>svg]:size-3.5 [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        highlight: "border-highlight bg-highlight-tint text-highlight-text [&>svg]:text-highlight",
        neutral: "border-border bg-surface text-text-muted",
        published: "border-primary/30 bg-primary-tint text-primary",
        removed: "border-danger/30 bg-bg text-danger",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

/** Textos permitidos para la etiqueta ámbar (DESIGN.md, "Acento ámbar"). */
export type HighlightLabel = "Destacado" | "Más elegido" | LaunchLabel;

type BadgeProps = React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>;

function Badge({ className, variant = "neutral", ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

/** Etiqueta ámbar: solo acepta sus tres textos. */
function HighlightBadge({
  label,
  className,
  ...props
}: Omit<React.ComponentProps<"span">, "children"> & { label: HighlightLabel }) {
  return (
    <Badge variant="highlight" className={className} {...props}>
      {label}
    </Badge>
  );
}

export { Badge, HighlightBadge, badgeVariants };

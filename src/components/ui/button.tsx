import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { Slot } from "radix-ui";

/**
 * Botones de DESIGN.md:
 * - `primary`: fondo petróleo, uno por pantalla, 48 de alto.
 * - `secondary`: borde cálido neutro y texto oscuro sobre fondo tarjeta (sin petróleo, para no competir).
 * - `google`: botón blanco limpio para ingreso con Google.
 * - `tertiary`: superficie suave sin borde para acciones de apoyo.
 * - `text`: solo texto neutro oscuro, para acciones menores.
 * - `whatsapp`: el único botón relleno de verde. Solo para contactar al dueño.
 * - `danger`: texto rojo, fondo blanco. Para eliminar y dar de baja.
 */
const buttonVariants = cva(
  "group/button inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border border-transparent font-semibold whitespace-nowrap transition-[transform,background-color,border-color,color,box-shadow] duration-150 outline-none select-none active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-danger [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        primary: "bg-primary text-white shadow-xs hover:bg-primary-hover active:bg-primary-active",
        secondary:
          "border-border-strong bg-card text-text shadow-2xs hover:border-text/35 hover:bg-surface active:bg-border/70",
        google:
          "border-border-strong bg-card text-text shadow-2xs hover:border-text/35 hover:bg-surface active:bg-border/70",
        tertiary: "bg-surface text-text hover:bg-border/70 active:bg-border",
        text: "bg-transparent px-2 text-text hover:bg-surface active:bg-border/60",
        whatsapp:
          "bg-whatsapp text-white shadow-xs hover:bg-whatsapp-hover active:bg-whatsapp-active",
        danger:
          "border-danger/30 bg-card text-danger hover:border-danger/50 hover:bg-danger-tint active:bg-danger-tint/80",
        /** Para íconos sueltos (cerrar, menú). */
        ghost: "bg-transparent text-text hover:bg-surface active:bg-border/60",
      },
      size: {
        /** 48 de alto: acción principal. */
        lg: "h-12 px-5 text-base",
        /** 44 de alto: el mínimo para todo lo que se toca. */
        md: "h-11 px-4 text-base",
        icon: "size-11",
      },
      block: {
        true: "w-full",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "lg",
    },
  },
);

function Button({
  className,
  variant = "primary",
  size = "lg",
  block,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, block }), className)}
      {...props}
    />
  );
}

export { Button, buttonVariants };

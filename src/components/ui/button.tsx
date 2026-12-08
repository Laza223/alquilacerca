import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { Slot } from "radix-ui";

/**
 * Botones de DESIGN.md:
 * - `primary`: fondo petróleo, uno por pantalla, 48 de alto.
 * - `secondary`: borde y texto petróleo, fondo blanco.
 * - `text`: solo texto petróleo, para acciones menores.
 * - `whatsapp`: el único botón relleno de verde. Solo para contactar al dueño.
 * - `danger`: texto rojo, fondo blanco. Para eliminar y dar de baja.
 */
const buttonVariants = cva(
  "group/button inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border border-transparent font-semibold whitespace-nowrap transition-colors outline-none select-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-danger [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        primary: "bg-primary text-white hover:bg-primary-hover active:bg-primary-hover",
        secondary: "border-primary bg-bg text-primary hover:bg-primary-tint active:bg-primary-tint",
        text: "bg-transparent px-2 text-primary hover:bg-primary-tint active:bg-primary-tint",
        whatsapp: "bg-whatsapp text-white hover:bg-whatsapp-hover active:bg-whatsapp-hover",
        danger: "border-border bg-bg text-danger hover:bg-surface active:bg-surface",
        /** Para íconos sueltos (cerrar, menú). */
        ghost: "bg-transparent text-text hover:bg-surface active:bg-surface",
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

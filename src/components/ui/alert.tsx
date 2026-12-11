import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

/**
 * Aviso de DESIGN.md: franja con ícono y texto. Para la nota anti-estafa y las aclaraciones.
 * - `info`: superficie gris.
 * - `warning`: texto de advertencia sobre fondo crema.
 * - `danger`: errores.
 */
const alertVariants = cva(
  "group/alert relative grid w-full gap-0.5 rounded-lg border px-4 py-3 text-left type-small has-[>svg]:grid-cols-[auto_1fr] has-[>svg]:gap-x-3 *:[svg]:row-span-2 *:[svg]:mt-0.5 *:[svg]:size-5 *:[svg]:shrink-0",
  {
    variants: {
      variant: {
        info: "border-border bg-surface text-text *:[svg]:text-text-muted",
        warning:
          "border-warning-text/20 bg-warning-tint text-warning-text *:[svg]:text-warning-text",
        danger: "border-danger/30 bg-danger-tint text-danger *:[svg]:text-danger",
      },
    },
    defaultVariants: {
      variant: "info",
    },
  },
);

function Alert({
  className,
  variant = "info",
  role,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      role={role ?? (variant === "danger" ? "alert" : "note")}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  );
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn("font-semibold group-has-[>svg]/alert:col-start-2", className)}
      {...props}
    />
  );
}

function AlertDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn("text-pretty [&_a]:underline [&_a]:underline-offset-3", className)}
      {...props}
    />
  );
}

export { Alert, AlertTitle, AlertDescription };

import type * as React from "react";
import { cn } from "cn";
import { logoGeometry, type LogoTheme, type LogoVariant, type ShapeColor } from "./logo-geometry";

/**
 * Logo de AlquilaCerca en sus variantes (DESIGN.md, "Logo").
 * Todo es vector: el wordmark está dibujado con trazos y no depende de ninguna fuente.
 *
 * - `variant="horizontal"`: barra superior.
 * - `variant="vertical"`: home, login y emails.
 * - `variant="mark"`: isotipo solo. Debajo de 32 px usa la versión simplificada sola.
 * - `theme="mono"`: una tinta con `currentColor` (por ejemplo, blanco sobre una foto).
 */

type LogoSize = "sm" | "md" | "lg";

/** Alto en píxeles de cada tamaño. Mínimos de DESIGN.md: 24 el horizontal, 16 el isotipo. */
const HEIGHTS: Record<LogoVariant, Record<LogoSize, number>> = {
  horizontal: { sm: 28, md: 36, lg: 44 },
  vertical: { sm: 72, md: 104, lg: 128 },
  mark: { sm: 32, md: 46, lg: 74 },
};

const MIN_HEIGHT: Record<LogoVariant, number> = { horizontal: 24, vertical: 48, mark: 16 };

const FILLS: Record<ShapeColor, string> = {
  primary: "var(--color-primary, #0F766E)",
  text: "var(--color-text, #0F172A)",
  accent: "var(--color-highlight, #D97706)",
  white: "#FFFFFF",
  current: "currentColor",
};

export type LogoProps = Omit<React.ComponentProps<"svg">, "children" | "height" | "width"> & {
  variant?: LogoVariant;
  theme?: LogoTheme;
  size?: LogoSize;
  /** Alto exacto en píxeles. Pisa a `size`. */
  height?: number;
  /** Fuerza la versión simplificada del isotipo. Se activa sola debajo de 32 px. */
  simplified?: boolean;
  /** Nombre accesible. Pasá `""` si el logo es decorativo (por ejemplo, junto al texto). */
  title?: string;
};

export function Logo({
  variant = "horizontal",
  theme = "default",
  size = "md",
  height,
  simplified,
  title = "AlquilaCerca",
  className,
  ...props
}: LogoProps) {
  const pixelHeight = Math.max(height ?? HEIGHTS[variant][size], MIN_HEIGHT[variant]);
  const useSimplified = variant === "mark" && (simplified ?? pixelHeight < 32);
  const geometry = logoGeometry(variant, theme, useSimplified);
  const pixelWidth = Math.round((pixelHeight * geometry.width) / geometry.height);
  const decorative = title === "";

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${geometry.width} ${geometry.height}`}
      width={pixelWidth}
      height={pixelHeight}
      role={decorative ? undefined : "img"}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : title}
      focusable="false"
      data-slot="logo"
      data-variant={variant}
      className={cn("shrink-0 select-none", className)}
      {...props}
    >
      {geometry.shapes.map((shape, index) => (
        <path
          key={index}
          d={shape.d}
          fill={FILLS[shape.color]}
          fillRule={shape.fillRule}
          transform={shape.transform}
        />
      ))}
    </svg>
  );
}

/** Atajo de DESIGN.md para la barra superior. */
export function LogoHorizontal(props: Omit<LogoProps, "variant">) {
  return <Logo variant="horizontal" {...props} />;
}

/** Atajo de DESIGN.md para el isotipo. */
export function LogoMark(props: Omit<LogoProps, "variant">) {
  return <Logo variant="mark" {...props} />;
}

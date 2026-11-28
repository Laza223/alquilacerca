import { WORDMARK } from "./wordmark-paths";

/**
 * Geometría del logo de AlquilaCerca (DESIGN.md, "Logo").
 * La usan el componente `<Logo />` y el script que genera los íconos, así son idénticos.
 *
 * Isotipo en una grilla de 100 × 116 (redibujado de Lazar sobre el original):
 * pin de círculo de radio 44 con centro en (50, 48) y punta en (50, 112); casa con techo
 * a dos aguas y aleros, puerta hasta la base y punto ámbar en la puerta.
 */

export const BRAND_COLORS = {
  primary: "#0F766E",
  text: "#0F172A",
  accent: "#D97706",
  white: "#FFFFFF",
} as const;

/** Caja visible del isotipo dentro de su grilla de 100 × 116. */
const MARK_BOX = { x: 6, y: 4, width: 88, height: 108 } as const;

const PIN = "M50 112C34 94 6 68 6 48A44 44 0 1 1 94 48C94 68 66 94 50 112Z";

/** Casa con la puerta como hueco que llega a la base. */
const HOUSE = "M50 20L80 44L71 44L71 70L56 70L56 53L44 53L44 70L29 70L29 44L20 44Z";

/** Versión para menos de 32 píxeles: puerta más ancha y sin punto. */
const HOUSE_SIMPLIFIED = "M50 20L81 45L72 45L72 70L59 70L59 51L41 51L41 70L28 70L28 45L19 45Z";

const DOT = { cx: 50, cy: 61.5, r: 3.4 } as const;

/** El punto ámbar como hueco, para las versiones de una tinta. */
const DOT_HOLE = `M${DOT.cx + DOT.r} ${DOT.cy}A${DOT.r} ${DOT.r} 0 1 0 ${DOT.cx - DOT.r} ${DOT.cy}A${DOT.r} ${DOT.r} 0 1 0 ${DOT.cx + DOT.r} ${DOT.cy}Z`;

export type LogoVariant = "horizontal" | "vertical" | "mark";
export type LogoTheme = "default" | "mono";

/** Color lógico de cada forma: el componente lo pasa a tokens y el script a hex. */
export type ShapeColor = "primary" | "text" | "accent" | "white" | "current";

export type LogoShape = {
  d: string;
  color: ShapeColor;
  /** Transformación de la forma dentro del viewBox. */
  transform?: string;
  fillRule?: "evenodd";
};

export type LogoGeometry = {
  width: number;
  height: number;
  shapes: LogoShape[];
};

function markShapes(theme: LogoTheme, simplified: boolean, transform: string): LogoShape[] {
  const house = simplified ? HOUSE_SIMPLIFIED : HOUSE;
  if (theme === "mono") {
    // Una tinta: la casa y el punto quedan perforados.
    const d = simplified ? `${PIN}${house}` : `${PIN}${house}${DOT_HOLE}`;
    return [{ d, color: "current", transform, fillRule: "evenodd" }];
  }
  const shapes: LogoShape[] = [
    { d: PIN, color: "primary", transform },
    { d: house, color: "white", transform },
  ];
  if (!simplified) {
    shapes.push({
      d: `M${DOT.cx + DOT.r} ${DOT.cy}A${DOT.r} ${DOT.r} 0 1 0 ${DOT.cx - DOT.r} ${DOT.cy}A${DOT.r} ${DOT.r} 0 1 0 ${DOT.cx + DOT.r} ${DOT.cy}Z`,
      color: "accent",
      transform,
    });
  }
  return shapes;
}

function wordmarkShapes(theme: LogoTheme, transform: string): LogoShape[] {
  return [
    { d: WORDMARK.alquila, color: theme === "mono" ? "current" : "text", transform },
    { d: WORDMARK.cerca, color: theme === "mono" ? "current" : "primary", transform },
  ];
}

const round = (n: number) => Math.round(n * 100) / 100;

/** Isotipo solo, recortado a su caja visible. */
function markGeometry(theme: LogoTheme, simplified: boolean): LogoGeometry {
  return {
    width: MARK_BOX.width,
    height: MARK_BOX.height,
    shapes: markShapes(theme, simplified, `translate(${-MARK_BOX.x} ${-MARK_BOX.y})`),
  };
}

/** Wordmark en unidades de 1 em = 100. */
const WORD = {
  width: WORDMARK.box.x2 - WORDMARK.box.x1,
  ascent: -WORDMARK.box.y1,
  descent: WORDMARK.box.y2,
};

/**
 * Horizontal: el isotipo mide 1,6 em de alto y el centro de las letras se alinea con el
 * centro del círculo del pin. Proporciones tomadas del componente de Lazar.
 */
function horizontalGeometry(theme: LogoTheme): LogoGeometry {
  const markHeight = 160;
  const scale = markHeight / MARK_BOX.height;
  const markWidth = MARK_BOX.width * scale;
  const gap = 40;
  const circleCenterY = (48 - MARK_BOX.y) * scale;
  const baseline = circleCenterY + WORD.ascent / 2;
  const height = Math.max(markHeight, baseline + WORD.descent);
  const markTransform = `scale(${round(scale)}) translate(${-MARK_BOX.x} ${-MARK_BOX.y})`;
  const wordTransform = `translate(${round(markWidth + gap - WORDMARK.box.x1)} ${round(baseline)})`;
  return {
    width: round(markWidth + gap + WORD.width),
    height: round(height),
    shapes: [...markShapes(theme, false, markTransform), ...wordmarkShapes(theme, wordTransform)],
  };
}

/** Vertical: isotipo centrado arriba (2,16 em de alto) y wordmark abajo. */
function verticalGeometry(theme: LogoTheme): LogoGeometry {
  const markHeight = 216;
  const scale = markHeight / MARK_BOX.height;
  const markWidth = MARK_BOX.width * scale;
  const gap = 36;
  const baseline = markHeight + gap + WORD.ascent;
  const width = Math.max(WORD.width, markWidth);
  const markX = (width - markWidth) / 2;
  const markTransform = `translate(${round(markX)} 0) scale(${round(scale)}) translate(${-MARK_BOX.x} ${-MARK_BOX.y})`;
  const wordTransform = `translate(${round((width - WORD.width) / 2 - WORDMARK.box.x1)} ${round(baseline)})`;
  return {
    width: round(width),
    height: round(baseline + WORD.descent),
    shapes: [...markShapes(theme, false, markTransform), ...wordmarkShapes(theme, wordTransform)],
  };
}

export function logoGeometry(
  variant: LogoVariant,
  theme: LogoTheme = "default",
  simplified = false,
): LogoGeometry {
  if (variant === "mark") return markGeometry(theme, simplified);
  if (variant === "vertical") return verticalGeometry(theme);
  return horizontalGeometry(theme);
}

/** SVG completo como texto, con colores en hex. Para íconos, emails e imágenes. */
export function logoSvg(
  variant: LogoVariant,
  options: {
    theme?: LogoTheme;
    simplified?: boolean;
    currentColor?: string;
    width?: number;
    height?: number;
    title?: string;
  } = {},
): string {
  const { theme = "default", simplified = false, currentColor = BRAND_COLORS.text } = options;
  const geometry = logoGeometry(variant, theme, simplified);
  const hex = (color: ShapeColor) =>
    color === "current" ? currentColor : BRAND_COLORS[color === "text" ? "text" : color];
  const body = geometry.shapes
    .map(
      (s) =>
        `<path d="${s.d}" fill="${hex(s.color)}"${s.fillRule ? ` fill-rule="${s.fillRule}"` : ""}${s.transform ? ` transform="${s.transform}"` : ""}/>`,
    )
    .join("");
  const size =
    options.width || options.height
      ? ` width="${options.width ?? ""}" height="${options.height ?? ""}"`.replace(/ \w+=""/g, "")
      : "";
  const title = options.title ? `<title>${options.title}</title>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${geometry.width} ${geometry.height}"${size}>${title}${body}</svg>`;
}

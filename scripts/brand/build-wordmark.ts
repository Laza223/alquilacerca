/**
 * Genera los trazos vectoriales del wordmark "alquilacerca" a partir de Plus Jakarta Sans
 * (licencia OFL): "alquila" en 600 y "cerca" en 700, con espaciado de -0,035 em.
 * El resultado se guarda en `src/components/brand/wordmark-paths.ts`, así el logo no
 * depende de que cargue ninguna fuente y se ve igual en el sitio, los emails y las imágenes.
 *
 * Uso: pnpm brand:wordmark
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import opentype, { type Font } from "opentype.js";

const require = createRequire(import.meta.url);
const UNITS = 100; // tamaño de letra en unidades del viewBox
const LETTER_SPACING = -0.035 * UNITS;

function loadFont(weight: 600 | 700): Font {
  const file = require.resolve(
    `@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-${weight}-normal.woff`,
  );
  const buffer = readFileSync(file);
  return opentype.parse(
    buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
  );
}

type Segment = { text: string; font: Font };

const fmt = (n: number) => String(Math.round(n * 100) / 100);

/**
 * Pasa los comandos del contorno a SVG tal cual (y hacia abajo, línea de base en 0).
 * No se usa `toPathData` de opentype.js 2.0 porque invierte el eje y deja valores NaN.
 */
function toSvgPath(path: opentype.Path): string {
  return path.commands
    .map((c) => {
      switch (c.type) {
        case "M":
        case "L":
          return `${c.type}${fmt(c.x)} ${fmt(c.y)}`;
        case "Q":
          return `Q${fmt(c.x1)} ${fmt(c.y1)} ${fmt(c.x)} ${fmt(c.y)}`;
        case "C":
          return `C${fmt(c.x1)} ${fmt(c.y1)} ${fmt(c.x2)} ${fmt(c.y2)} ${fmt(c.x)} ${fmt(c.y)}`;
        case "Z":
          return "Z";
      }
    })
    .join("");
}

/** Ubica cada letra con su avance, el kerning de la fuente y el espaciado. */
function layout(segments: Segment[]) {
  let x = 0;
  const paths: string[] = [];
  const box = { x1: Infinity, x2: -Infinity, y1: Infinity, y2: -Infinity };
  for (const { text, font } of segments) {
    const scale = UNITS / font.unitsPerEm;
    // Letra por letra: estas letras no tienen ligaduras, y opentype.js no soporta
    // todas las sustituciones de la fuente.
    const glyphs = [...text].map((char) => font.charToGlyph(char));
    let pathData = "";
    glyphs.forEach((glyph, index) => {
      const path = glyph.getPath(x, 0, UNITS);
      pathData += toSvgPath(path);
      const b = path.getBoundingBox();
      if (Number.isFinite(b.x1)) {
        box.x1 = Math.min(box.x1, b.x1);
        box.x2 = Math.max(box.x2, b.x2);
        box.y1 = Math.min(box.y1, b.y1);
        box.y2 = Math.max(box.y2, b.y2);
      }
      const next = glyphs[index + 1];
      const kerning = next ? font.getKerningValue(glyph, next) * scale : 0;
      x += (glyph.advanceWidth ?? 0) * scale + kerning + LETTER_SPACING;
    });
    paths.push(pathData);
  }
  return { paths, box };
}

const semibold = loadFont(600);
const bold = loadFont(700);
const {
  paths: [alquila, cerca],
  box,
} = layout([
  { text: "alquila", font: semibold },
  { text: "cerca", font: bold },
]);
if (!alquila || !cerca) throw new Error("No se generaron los trazos");

const xHeight = -semibold.getPath("x", 0, 0, UNITS).getBoundingBox().y1;

const round = (n: number) => Math.round(n * 100) / 100;
const output = `/**
 * Trazos del wordmark "alquilacerca", generados con \`pnpm brand:wordmark\`
 * (scripts/brand/build-wordmark.ts) a partir de Plus Jakarta Sans, licencia OFL.
 * No editar a mano.
 *
 * Unidades: 1 em = ${UNITS}. La línea de base está en y = 0.
 */
export const WORDMARK = {
  alquila: "${alquila}",
  cerca: "${cerca}",
  /** Caja que ocupan las letras (y negativo es hacia arriba). */
  box: { x1: ${round(box.x1)}, x2: ${round(box.x2)}, y1: ${round(box.y1)}, y2: ${round(box.y2)} },
  /** Alto de la "a": la medida del área de respeto. */
  xHeight: ${round(xHeight)},
  em: ${UNITS},
} as const;
`;

writeFileSync("src/components/brand/wordmark-paths.ts", output);
console.log("Wordmark generado:", { box, xHeight: round(xHeight) });

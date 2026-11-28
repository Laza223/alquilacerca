/**
 * Fotos de ejemplo para los avisos de prueba (claves `demo/…`). Se dibujan con formas
 * simples a partir de la clave: no se descargan fotos de terceros ni se suben binarios.
 * Solo las usa la ruta local de imágenes, fuera de producción.
 */
import sharp from "sharp";

const WALLS = ["#E7E1D7", "#DCE6E4", "#E9E4EF", "#F1E7D8", "#DDE5EE", "#ECE3DE"];
const FLOORS = ["#B08D6A", "#9C7B5B", "#C2A27F", "#8E8A84", "#A7896C"];
const ACCENTS = ["#0F766E", "#115E59", "#475569", "#7C5E3C", "#3F6E8C"];

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const at = <T>(values: readonly T[], n: number) => values[n % values.length] as T;

export function demoPhotoSvg(key: string): string {
  const h = hash(key);
  const wall = at(WALLS, h);
  const floor = at(FLOORS, h >>> 3);
  const accent = at(ACCENTS, h >>> 6);
  const variant = (h >>> 9) % 3;
  const windowX = 180 + ((h >>> 12) % 700);
  const furniture =
    variant === 0
      ? `<rect x="760" y="760" width="560" height="170" rx="24" fill="${accent}"/><rect x="740" y="700" width="600" height="90" rx="30" fill="${accent}" opacity=".85"/>`
      : variant === 1
        ? `<rect x="300" y="820" width="460" height="22" fill="#5B4636"/><rect x="320" y="842" width="18" height="120" fill="#5B4636"/><rect x="722" y="842" width="18" height="120" fill="#5B4636"/><circle cx="1180" cy="760" r="90" fill="${accent}" opacity=".8"/>`
        : `<rect x="1050" y="560" width="300" height="400" rx="10" fill="#FFFFFF" opacity=".75"/><rect x="200" y="780" width="640" height="180" rx="20" fill="${accent}" opacity=".8"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200" viewBox="0 0 1600 1200">
  <rect width="1600" height="1200" fill="${wall}"/>
  <polygon points="0,960 1600,960 1600,1200 0,1200" fill="${floor}"/>
  <rect x="${windowX}" y="220" width="420" height="440" rx="8" fill="#BFE3F2" stroke="#FFFFFF" stroke-width="22"/>
  <line x1="${windowX + 210}" y1="220" x2="${windowX + 210}" y2="660" stroke="#FFFFFF" stroke-width="14"/>
  ${furniture}
  <rect x="40" y="1110" width="330" height="56" rx="28" fill="#0F172A" opacity=".55"/>
  <text x="205" y="1148" font-family="sans-serif" font-size="30" fill="#FFFFFF" text-anchor="middle">Foto de ejemplo</text>
</svg>`;
}

export async function renderDemoPhoto(
  key: string,
  width: number,
  format: "webp" | "jpeg",
): Promise<Buffer> {
  const image = sharp(Buffer.from(demoPhotoSvg(key))).resize({
    width,
    height: Math.round((width * 3) / 4),
    fit: "cover",
  });
  return format === "webp"
    ? image.webp({ quality: 72 }).toBuffer()
    : image.jpeg({ quality: 75, mozjpeg: true }).toBuffer();
}

/**
 * Genera los archivos que derivan del logo (DESIGN.md, "Variantes"):
 * ícono de pestaña (SVG e ICO), ícono para iPhone, íconos de aplicación,
 * imagen genérica para compartir y logo para emails.
 *
 * Uso: pnpm brand:assets
 */
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { BRAND_COLORS, logoGeometry, logoSvg } from "../../src/components/brand/logo-geometry";

const WHITE = "#FFFFFF";

/** Isotipo centrado en un cuadrado, ocupando `fill` del alto. */
function squareMark(
  size: number,
  options: { fill: number; simplified?: boolean; background?: string },
) {
  const mark = logoGeometry("mark", "default", options.simplified ?? false);
  const height = size * options.fill;
  const width = (height * mark.width) / mark.height;
  const inner = logoSvg("mark", { simplified: options.simplified ?? false, height, width });
  const x = (size - width) / 2;
  const y = (size - height) / 2;
  const background = options.background
    ? `<rect width="${size}" height="${size}" fill="${options.background}"/>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">${background}<svg x="${x}" y="${y}" width="${width}" height="${height}" viewBox="0 0 ${mark.width} ${mark.height}">${inner.replace(/^<svg[^>]*>|<\/svg>$/g, "")}</svg></svg>`;
}

async function png(svg: string, size?: { width: number; height: number }) {
  let image = sharp(Buffer.from(svg), { density: 300 });
  if (size) image = image.resize(size.width, size.height);
  return image.png({ compressionLevel: 9 }).toBuffer();
}

/** ICO con PNG adentro (lo leen todos los navegadores actuales). */
function ico(images: { size: number; data: Buffer }[]) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const entries: Buffer[] = [];
  let offset = 6 + images.length * 16;
  for (const { size, data } of images) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    entries.push(entry);
  }
  return Buffer.concat([header, ...entries, ...images.map((i) => i.data)]);
}

mkdirSync("public/icons", { recursive: true });
mkdirSync("public/brand", { recursive: true });

// Ícono de pestaña en vector: isotipo simplificado, nítido a 16 px.
writeFileSync("src/app/icon.svg", squareMark(32, { fill: 1, simplified: true }));

// favicon.ico para navegadores que no usan el SVG: 16, 32 y 48.
const icoImages = await Promise.all(
  [16, 32, 48].map(async (size) => ({
    size,
    data: await png(squareMark(size, { fill: 1, simplified: size < 32 }), {
      width: size,
      height: size,
    }),
  })),
);
writeFileSync("src/app/favicon.ico", ico(icoImages));

// iPhone: fondo blanco, sin transparencia.
writeFileSync(
  "src/app/apple-icon.png",
  await png(squareMark(180, { fill: 0.7, background: WHITE }), { width: 180, height: 180 }),
);

// Íconos de aplicación (manifest).
for (const size of [192, 512]) {
  writeFileSync(
    `public/icons/icon-${size}.png`,
    await png(squareMark(size, { fill: 0.72, background: WHITE }), { width: size, height: size }),
  );
}
// Versión "maskable": el isotipo dentro de la zona segura del 60 %.
writeFileSync(
  "public/icons/icon-maskable-512.png",
  await png(squareMark(512, { fill: 0.56, background: WHITE }), { width: 512, height: 512 }),
);

// Imagen genérica para compartir, 1200 × 630.
{
  const vertical = logoGeometry("vertical");
  const height = 330;
  const width = (height * vertical.width) / vertical.height;
  const inner = logoSvg("vertical").replace(/^<svg[^>]*>|<\/svg>$/g, "");
  const og = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
<rect width="1200" height="630" fill="${WHITE}"/>
<rect y="606" width="1200" height="24" fill="${BRAND_COLORS.primary}"/>
<svg x="${(1200 - width) / 2}" y="${(606 - height) / 2}" width="${width}" height="${height}" viewBox="0 0 ${vertical.width} ${vertical.height}">${inner}</svg>
</svg>`;
  writeFileSync("src/app/opengraph-image.png", await png(og, { width: 1200, height: 630 }));
}

// Logo para emails: PNG (los programas de correo no muestran SVG), al doble de tamaño.
writeFileSync(
  "public/brand/logo-email.png",
  await sharp(Buffer.from(logoSvg("vertical", { height: 192 })), { density: 300 })
    .resize({ height: 192 })
    .flatten({ background: WHITE })
    .png({ compressionLevel: 9 })
    .toBuffer(),
);

// Copias en vector para usar fuera del sitio.
writeFileSync("public/brand/logo-horizontal.svg", logoSvg("horizontal", { title: "AlquilaCerca" }));
writeFileSync("public/brand/logo-vertical.svg", logoSvg("vertical", { title: "AlquilaCerca" }));
writeFileSync("public/brand/logo-mark.svg", logoSvg("mark", { title: "AlquilaCerca" }));

console.log("Íconos e imágenes de marca generados.");

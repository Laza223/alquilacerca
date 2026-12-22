/**
 * Imagen para compartir de cada aviso y de cada localidad (docs/designs/seo.md, "Imagen para
 * compartir"): 1200 × 630, JPG de menos de 300 KB para que WhatsApp la muestre siempre.
 *
 * Se arma al pedirla y la guarda la caché de Vercel. La dirección lleva la versión del aviso
 * (`shareImageVersion`), así que al cambiar el precio, la zona o la portada cambia la dirección
 * y las redes toman la nueva.
 *
 * Lo que nunca lleva: calle, teléfono ni nombre del dueño. Solo usa lo que da la lectura pública.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { captureException } from "@sentry/nextjs";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { BRAND_COLORS, logoSvg } from "@/components/brand/logo-geometry";
import { SHARE_IMAGE_SIZE, type ListingShareText } from "@/lib/seo";

const { width: WIDTH, height: HEIGHT } = SHARE_IMAGE_SIZE;
const PHOTO_WIDTH = 600;
const JPEG_QUALITY = 82;
/** Por encima de esto WhatsApp puede no mostrar la imagen. */
export const MAX_SHARE_IMAGE_BYTES = 300 * 1024;

const COLORS = {
  bg: "#FCFBF9",
  surface: "#F3F1EC",
  text: "#111827",
  muted: "#4B5563",
  primary: BRAND_COLORS.primary,
  primaryTint: "#F0FDFA",
} as const;

/**
 * Tipografías de la marca (DESIGN.md): Plus Jakarta Sans para precios y títulos, Inter para el
 * resto. En TTF y solo caracteres latinos: el generador no lee WOFF2. `next.config.ts` las suma a
 * la función de `/og` en Vercel (`outputFileTracingIncludes`).
 */
const FONT_DIR = join(process.cwd(), "src/modules/media/fonts");
const FONT_FILES = [
  { name: "Jakarta", file: "PlusJakartaSans-Bold.ttf", weight: 700 },
  { name: "Jakarta", file: "PlusJakartaSans-ExtraBold.ttf", weight: 800 },
  { name: "Inter", file: "Inter-Regular.ttf", weight: 400 },
  { name: "Inter", file: "Inter-SemiBold.ttf", weight: 600 },
] as const;

type ImageFont = { name: string; data: Buffer; weight: 400 | 600 | 700 | 800; style: "normal" };
let fontsPromise: Promise<ImageFont[]> | null = null;

/**
 * Si no se pueden leer, la imagen sale igual con la letra por defecto (como antes de sumarlas) y
 * queda el error en Sentry: una imagen con otra letra es mejor que ninguna.
 */
export async function brandFonts(): Promise<ImageFont[]> {
  try {
    return await loadBrandFonts();
  } catch (error) {
    console.error("No se pudieron leer las tipografías de las imágenes para compartir", error);
    captureException(error);
    return [];
  }
}

function loadBrandFonts(): Promise<ImageFont[]> {
  fontsPromise ??= Promise.all(
    FONT_FILES.map(async ({ name, file, weight }) => ({
      name,
      weight,
      style: "normal" as const,
      data: await readFile(join(FONT_DIR, file)),
    })),
  ).catch((error: unknown) => {
    // Que el próximo pedido lo vuelva a intentar en vez de quedar roto.
    fontsPromise = null;
    throw error;
  });
  return fontsPromise;
}

export const BODY_FONT = "Inter";
export const DISPLAY_FONT = "Jakarta";

export function svgDataUri(svg: string): string {
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

const LOGO = svgDataUri(logoSvg("horizontal", { height: 52 }));
const MARK_WHITE = svgDataUri(
  logoSvg("mark", { height: 180, theme: "mono", currentColor: "#FFFFFF" }),
);
const LOGO_WHITE = svgDataUri(
  logoSvg("horizontal", { height: 60, theme: "mono", currentColor: "#FFFFFF" }),
);

export type CoverResult =
  | { status: "ok"; dataUri: string }
  | { status: "none" }
  /** Había portada pero no se pudo bajar: la imagen sale sin foto y no se guarda mucho tiempo. */
  | { status: "failed" };

/**
 * Baja la portada en JPG (el generador no lee AVIF ni WebP), recortada al tamaño en que se
 * dibuja. Por defecto, el panel de la imagen para WhatsApp.
 */
export async function fetchCover(
  url: string | null,
  size: { width: number; height: number } = { width: PHOTO_WIDTH, height: HEIGHT },
): Promise<CoverResult> {
  if (!url) return { status: "none" };
  try {
    const response = await fetch(url, {
      headers: { accept: "image/jpeg" },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return { status: "failed" };
    const source = Buffer.from(await response.arrayBuffer());
    // Recortada al tamaño del panel: pesa menos y no depende del formato que llegó.
    const jpeg = await sharp(source)
      .resize(size.width, size.height, { fit: "cover" })
      .jpeg({ quality: 85 })
      .toBuffer();
    return { status: "ok", dataUri: `data:image/jpeg;base64,${jpeg.toString("base64")}` };
  } catch {
    return { status: "failed" };
  }
}

export async function toJpeg(image: ImageResponse): Promise<Buffer> {
  const png = Buffer.from(await image.arrayBuffer());
  return sharp(png).jpeg({ quality: JPEG_QUALITY, mozjpeg: true }).toBuffer();
}

function Stamp() {
  return (
    <div
      style={{
        display: "flex",
        alignSelf: "flex-start",
        padding: "10px 20px",
        borderRadius: 999,
        background: COLORS.primaryTint,
        color: COLORS.primary,
        fontSize: 28,
        fontWeight: 600,
      }}
    >
      Dueño directo
    </div>
  );
}

export async function renderListingShareImage(input: {
  text: ListingShareText;
  cover: string | null;
  rented: boolean;
}): Promise<Buffer> {
  const { text, cover, rented } = input;
  const image = new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        background: COLORS.bg,
        fontFamily: BODY_FONT,
      }}
    >
      <div
        style={{
          display: "flex",
          width: PHOTO_WIDTH,
          height: HEIGHT,
          background: cover ? COLORS.surface : COLORS.primary,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- lo dibuja el generador, no el navegador
          <img src={cover} width={PHOTO_WIDTH} height={HEIGHT} alt="" />
        ) : (
          // Sin portada, el isotipo en blanco sobre el color de la marca.
          // eslint-disable-next-line @next/next/no-img-element -- lo dibuja el generador, no el navegador
          <img src={MARK_WHITE} height={180} alt="" />
        )}
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: WIDTH - PHOTO_WIDTH,
          padding: "56px 52px",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <Stamp />
          {rented ? (
            <div style={{ display: "flex", fontSize: 30, fontWeight: 600, color: COLORS.muted }}>
              Ya se alquiló
            </div>
          ) : null}
          <div
            style={{
              display: "flex",
              fontFamily: DISPLAY_FONT,
              fontSize: 76,
              fontWeight: 800,
              color: COLORS.text,
              lineHeight: 1.05,
            }}
          >
            {text.price}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 34,
              fontWeight: 600,
              color: COLORS.text,
              lineHeight: 1.2,
            }}
          >
            {text.kind}
          </div>
          <div style={{ display: "flex", fontSize: 32, color: COLORS.muted, lineHeight: 1.25 }}>
            {text.place}
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- lo dibuja el generador, no el navegador */}
        <img src={LOGO} height={52} alt="" />
      </div>
    </div>,
    { ...SHARE_IMAGE_SIZE, fonts: await brandFonts() },
  );
  return toJpeg(image);
}

export async function renderZoneShareImage(input: {
  localityName: string;
  provinceName: string;
}): Promise<Buffer> {
  const image = new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        width: "100%",
        height: "100%",
        padding: "72px 80px",
        background: COLORS.primary,
        color: "#FFFFFF",
        fontFamily: BODY_FONT,
      }}
    >
      <div style={{ display: "flex", fontSize: 34, fontWeight: 600, opacity: 0.9 }}>
        Alquileres de dueño directo
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div
          style={{
            display: "flex",
            fontFamily: DISPLAY_FONT,
            fontSize: 104,
            fontWeight: 800,
            lineHeight: 1.02,
          }}
        >
          {input.localityName}
        </div>
        <div style={{ display: "flex", fontSize: 38, opacity: 0.9 }}>
          {input.provinceName} · Sin inmobiliarias
        </div>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- lo dibuja el generador, no el navegador */}
      <img src={LOGO_WHITE} height={60} alt="" />
    </div>,
    { ...SHARE_IMAGE_SIZE, fonts: await brandFonts() },
  );
  return toJpeg(image);
}

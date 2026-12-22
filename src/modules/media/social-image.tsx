/**
 * Posteo e historia para Instagram (docs/designs/seo.md, "Imagen para Instagram"). Parte del
 * cartel que los dueños cuelgan en la calle, "Dueño alquila": el título ocupa todo el ancho, abajo
 * van hasta tres fotos y los datos con los que alguien decide si escribe.
 *
 * Solo muestra `ListingSocialContent`, que sale de la lectura pública: nunca calle, teléfono ni
 * nombre del dueño.
 */
import { ImageResponse } from "next/og";
import { BRAND_COLORS, logoSvg } from "@/components/brand/logo-geometry";
import {
  SOCIAL_IMAGE_SIZES,
  SOCIAL_PHOTO_COUNT,
  type ListingSocialContent,
  type SocialFact,
  type SocialFactIcon,
  type SocialImageFormat,
} from "@/lib/seo";
import { BODY_FONT, brandFonts, DISPLAY_FONT, svgDataUri, toJpeg } from "./og-image";

const WHITE = "#FFFFFF";
/** Texto secundario sobre petróleo: 4,8 a 1 de contraste. */
const SOFT = "#E3F4F1";
const EMPTY_PHOTO = "#115E59";
const MARGIN = 56;
const GAP = 10;
const WIDTH = SOCIAL_IMAGE_SIZES.post.width;
const CONTENT_WIDTH = WIDTH - MARGIN * 2;

type Size = { width: number; height: number };

/**
 * `top` y `bottom`: en la historia, las franjas donde Instagram pone la cuenta y el campo para
 * responder. Quedan en el color de la marca, sin datos.
 *
 * Con tres fotos, el posteo pone las dos chicas al costado de la portada y la historia, abajo: así
 * todas quedan cerca de la proporción en que se sacan y se recortan poco.
 */
const LAYOUT: Record<
  SocialImageFormat,
  { top: number; bottom: number; grid: "side" | "below"; cover: Size; thumb: Size; single: Size }
> = {
  post: {
    top: 36,
    bottom: 52,
    grid: "side",
    cover: { width: 716, height: 590 },
    thumb: { width: 354, height: 290 },
    single: { width: WIDTH, height: 590 },
  },
  story: {
    top: 250,
    bottom: 250,
    grid: "below",
    cover: { width: WIDTH, height: 500 },
    thumb: { width: 535, height: 270 },
    single: { width: WIDTH, height: 780 },
  },
};

/** Con menos de tres fotos, la portada sola ocupa todo el lugar. */
export function socialPhotoSizes(format: SocialImageFormat, available: number): Size[] {
  const { cover, thumb, single } = LAYOUT[format];
  if (available === 0) return [];
  return available < SOCIAL_PHOTO_COUNT ? [single] : [cover, thumb, thumb];
}

/** Trazos de Lucide (licencia ISC), los mismos íconos de la ficha. */
const ICONS: Record<SocialFactIcon, string> = {
  area: '<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="m17.5 15.5 2-2"/>',
  bathroom:
    '<path d="M10 4 8 6"/><path d="M17 19v2"/><path d="M2 12h20"/><path d="M7 19v2"/><path d="M9 5 7.621 3.621A2.121 2.121 0 0 0 4 5v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/>',
  bedroom:
    '<path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8"/><path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4"/><path d="M12 4v6"/><path d="M2 18h20"/>',
  furnished:
    '<path d="M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3"/><path d="M2 16a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0z"/><path d="M4 18v2"/><path d="M20 18v2"/><path d="M12 4v9"/>',
  garage:
    '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
  outdoor:
    '<path d="M10 10v.2A3 3 0 0 1 8.9 16H5a3 3 0 0 1-1-5.8V10a3 3 0 0 1 6 0Z"/><path d="M7 16v6"/><path d="M13 19v3"/><path d="M12 19h8.3a1 1 0 0 0 .7-1.7L18 14h.3a1 1 0 0 0 .7-1.7L16 9h.2a1 1 0 0 0 .8-1.7L13 3l-1.4 1.5"/>',
  pets: '<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"/>',
  storage:
    '<path d="M18 21V10a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1v11"/><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 1.132-1.803l7.95-3.974a2 2 0 0 1 1.837 0l7.948 3.974A2 2 0 0 1 22 8z"/><path d="M6 13h12"/><path d="M6 17h12"/>',
  storefront:
    '<path d="M15 21v-5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5"/><path d="M17.774 10.31a1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.451 0 1.12 1.12 0 0 0-1.548 0 2.5 2.5 0 0 1-3.452 0 1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.77-3.248l2.889-4.184A2 2 0 0 1 7 2h10a2 2 0 0 1 1.653.873l2.895 4.192a2.5 2.5 0 0 1-3.774 3.244"/><path d="M4 10.95V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8.05"/>',
};

function Icon({ name }: { name: SocialFactIcon }) {
  const src = svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="${WHITE}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`,
  );
  // eslint-disable-next-line @next/next/no-img-element -- lo dibuja el generador, no el navegador
  return <img src={src} width={40} height={40} alt="" />;
}

const LOGO_HEIGHT = 64;
const LOGO = svgDataUri(
  logoSvg("horizontal", { height: LOGO_HEIGHT, theme: "mono", currentColor: WHITE }),
);
const MARK = svgDataUri(logoSvg("mark", { height: 260, theme: "mono", currentColor: WHITE }));

const FACT_SIZE = 34;
const FACT_GAP = 36;
/** Ancho aproximado de un dato: ícono, separación y texto en Inter. */
const factWidth = (fact: SocialFact) => 52 + fact.label.length * FACT_SIZE * 0.55;

/** Los datos que entran en un renglón, en orden de importancia. */
export function factsThatFit(facts: SocialFact[], width = CONTENT_WIDTH): SocialFact[] {
  const shown: SocialFact[] = [];
  let used = 0;
  for (const fact of facts) {
    const next = used + (shown.length ? FACT_GAP : 0) + factWidth(fact);
    if (next > width) continue;
    shown.push(fact);
    used = next;
  }
  return shown;
}

const EXPENSES_SIZE = 34;
const PRICE_GAP = 24;

/** El precio va lo más grande posible sin partirse, dejando lugar para las expensas al lado. */
export function priceFontSize(price: string, expenses: string): number {
  const room = CONTENT_WIDTH - PRICE_GAP - expenses.length * EXPENSES_SIZE * 0.55;
  return Math.round(Math.max(64, Math.min(108, room / (price.length * 0.62))));
}

function Photos({
  sizes,
  photos,
  grid,
}: {
  sizes: Size[];
  photos: (string | null)[];
  grid: "side" | "below";
}) {
  const photo = (index: number) => {
    const size = sizes[index]!;
    const src = photos[index];
    return src ? (
      // eslint-disable-next-line @next/next/no-img-element -- lo dibuja el generador, no el navegador
      <img src={src} width={size.width} height={size.height} alt="" />
    ) : (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          ...size,
          background: EMPTY_PHOTO,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- lo dibuja el generador, no el navegador */}
        <img src={MARK} height={Math.min(260, size.height / 2)} alt="" />
      </div>
    );
  };
  return (
    <div
      style={{
        display: "flex",
        flexDirection: grid === "side" ? "row" : "column",
        flexShrink: 0,
        gap: GAP,
      }}
    >
      {photo(0)}
      {sizes.length === SOCIAL_PHOTO_COUNT ? (
        <div
          style={{ display: "flex", flexDirection: grid === "side" ? "column" : "row", gap: GAP }}
        >
          {photo(1)}
          {photo(2)}
        </div>
      ) : null}
    </div>
  );
}

export async function renderListingSocialImage(input: {
  format: SocialImageFormat;
  content: ListingSocialContent;
  /** Una por cada tamaño de `socialPhotoSizes`; `null` si no se pudo bajar. */
  photos: (string | null)[];
  host: string;
}): Promise<Buffer> {
  const { format, content, host } = input;
  const layout = LAYOUT[format];
  const expenses = content.expenses ?? "por mes";
  // Sin foto (o si faltó alguna de las chicas) queda la portada sola, sin huecos.
  const complete = input.photos.length === SOCIAL_PHOTO_COUNT && input.photos.every(Boolean);
  const sizes = socialPhotoSizes(format, complete ? SOCIAL_PHOTO_COUNT : 1);
  const image = new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        paddingTop: layout.top,
        paddingBottom: layout.bottom,
        background: BRAND_COLORS.primary,
        color: WHITE,
        fontFamily: BODY_FONT,
      }}
    >
      <div
        style={{
          display: "flex",
          flexShrink: 0,
          marginLeft: MARGIN - 8,
          marginBottom: 32,
          fontFamily: DISPLAY_FONT,
          fontSize: 164,
          fontWeight: 800,
          letterSpacing: -8,
          lineHeight: 1,
        }}
      >
        Dueño alquila
      </div>
      <Photos sizes={sizes} photos={input.photos} grid={layout.grid} />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          flexGrow: 1,
          padding: `34px ${MARGIN}px 0`,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", alignItems: "flex-end", gap: PRICE_GAP }}>
            <div
              style={{
                display: "flex",
                fontFamily: DISPLAY_FONT,
                fontSize: priceFontSize(content.price, expenses),
                fontWeight: 800,
                whiteSpace: "nowrap",
                letterSpacing: -4,
                lineHeight: 1,
              }}
            >
              {content.price}
            </div>
            <div
              style={{
                display: "flex",
                paddingBottom: 14,
                fontSize: EXPENSES_SIZE,
                color: SOFT,
                whiteSpace: "nowrap",
              }}
            >
              {expenses}
            </div>
          </div>
          <div
            style={{
              display: "flex",
              fontFamily: DISPLAY_FONT,
              fontSize: content.headline.length > 58 ? 40 : 48,
              fontWeight: 700,
              letterSpacing: -1,
              lineHeight: 1.15,
              textWrap: "balance",
            }}
          >
            {content.headline}
          </div>
        </div>
        <div style={{ display: "flex", gap: FACT_GAP, fontSize: FACT_SIZE }}>
          {factsThatFit(content.facts).map((fact) => (
            <div key={fact.icon} style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <Icon name={fact.icon} />
              {fact.label}
            </div>
          ))}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- lo dibuja el generador, no el navegador */}
          <img src={LOGO} height={LOGO_HEIGHT} alt="" />
          <div style={{ display: "flex", fontSize: 30, color: SOFT }}>
            {`Código ${content.code} en ${host}`}
          </div>
        </div>
      </div>
    </div>,
    { ...SOCIAL_IMAGE_SIZES[format], fonts: await brandFonts() },
  );
  return toJpeg(image);
}

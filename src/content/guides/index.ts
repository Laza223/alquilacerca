/**
 * Guías para dueños e inquilinos (ver docs/designs/seo.md, "Guías"). El contenido es nuestro y
 * usa el mismo Markdown reducido que los textos legales (`src/lib/simple-markdown.ts`).
 *
 * Una guía se publica al sumarla a esta lista. Antes, Lazar aprueba el texto.
 */
import { PUBLISH_WITHOUT_AGENCY_MARKDOWN } from "./publicar-alquiler-sin-inmobiliaria";

export type GuideAudience = "owner" | "tenant";

export type Guide = {
  /** Va en la dirección: `/guias/[slug]`. No se cambia una vez publicada. */
  slug: string;
  title: string;
  /** Para la descripción de la página y la tarjeta del índice. */
  description: string;
  audience: GuideAudience;
  /** Fechas en formato AAAA-MM-DD. */
  publishedAt: string;
  updatedAt: string;
  markdown: string;
};

export const GUIDE_AUDIENCE_LABELS: Record<GuideAudience, string> = {
  owner: "Para dueños",
  tenant: "Para quienes buscan",
};

export const GUIDES: readonly Guide[] = [
  {
    slug: "publicar-alquiler-sin-inmobiliaria",
    title: "Cómo publicar tu alquiler sin inmobiliaria",
    description:
      "Qué definir antes de publicar, cómo poner el precio, qué fotos sacar y cómo manejar las consultas y las visitas cuando alquilás tu propiedad por tu cuenta.",
    audience: "owner",
    publishedAt: "2026-12-11",
    updatedAt: "2026-12-11",
    markdown: PUBLISH_WITHOUT_AGENCY_MARKDOWN,
  },
];

export const GUIDES_PATH = "/guias";

export function guidePath(slug: string): string {
  return `${GUIDES_PATH}/${slug}`;
}

export function findGuide(slug: string): Guide | null {
  return GUIDES.find((guide) => guide.slug === slug) ?? null;
}

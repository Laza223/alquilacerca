/** Una guía. El contenido sale de `src/content/guides`; la ruta solo lo busca y lo muestra. */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LegalDocument } from "@/components/legal/legal-document";
import { PublishCta } from "@/components/listing/publish-cta";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { JsonLd } from "@/components/seo/json-ld";
import { findGuide, GUIDES, GUIDES_PATH, guidePath } from "@/content/guides";
import { formatDateLong } from "@/lib/dates";
import { articleJsonLd, breadcrumbJsonLd, pageRobots, type Crumb } from "@/lib/seo";

type Props = { params: Promise<{ slug: string }> };

// Solo existen las guías de la lista: cualquier otra dirección es un 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return GUIDES.map((guide) => ({ slug: guide.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const guide = findGuide((await params).slug);
  if (!guide) return { title: "No encontramos esta guía", robots: pageRobots(false) };
  const path = guidePath(guide.slug);
  return {
    title: guide.title,
    description: guide.description,
    alternates: { canonical: path },
    robots: pageRobots(true),
    openGraph: {
      type: "article",
      title: guide.title,
      description: guide.description,
      url: path,
      publishedTime: guide.publishedAt,
      modifiedTime: guide.updatedAt,
    },
  };
}

export default async function GuidePage({ params }: Props) {
  const guide = findGuide((await params).slug);
  if (!guide) notFound();

  const crumbs: Crumb[] = [
    { name: "Inicio", path: "/" },
    { name: "Guías", path: GUIDES_PATH },
    { name: guide.title, path: guidePath(guide.slug) },
  ];
  // Mediodía UTC: la fecha cae en el mismo día en hora de Buenos Aires.
  const updated = formatDateLong(new Date(`${guide.updatedAt}T12:00:00Z`), { withYear: true });

  return (
    <>
      <div className="mx-auto w-full max-w-form px-4 pt-2">
        <Breadcrumbs crumbs={crumbs} />
      </div>
      <LegalDocument
        title={guide.title}
        subtitle={`Actualizada el ${updated}.`}
        markdown={guide.markdown}
      />
      {guide.audience === "owner" && (
        <div className="mx-auto w-full max-w-form px-4 pb-12">
          <PublishCta />
        </div>
      )}
      <JsonLd data={[articleJsonLd(guide), breadcrumbJsonLd(crumbs)]} />
    </>
  );
}

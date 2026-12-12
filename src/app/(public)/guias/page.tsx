/** Índice de guías para dueños e inquilinos (docs/designs/seo.md, "Guías"). */
import type { Metadata } from "next";
import Link from "next/link";
import { PublishCta } from "@/components/listing/publish-cta";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { JsonLd } from "@/components/seo/json-ld";
import { GUIDE_AUDIENCE_LABELS, GUIDES, GUIDES_PATH, guidePath } from "@/content/guides";
import { breadcrumbJsonLd, pageRobots, type Crumb } from "@/lib/seo";

// Textos en borrador: los aprueba Lazar (docs/designs/seo.md, "Título y descripción").
export const metadata: Metadata = {
  title: "Guías para alquilar sin inmobiliaria",
  description:
    "Guías prácticas para dueños que alquilan por su cuenta y para quienes buscan alquiler de dueño directo.",
  alternates: { canonical: GUIDES_PATH },
  robots: pageRobots(true),
};

const CRUMBS: Crumb[] = [
  { name: "Inicio", path: "/" },
  { name: "Guías", path: GUIDES_PATH },
];

export default function GuidesPage() {
  return (
    <div className="mx-auto flex w-full max-w-form flex-col gap-6 px-4 pt-2 pb-12">
      <Breadcrumbs crumbs={CRUMBS} />
      <header className="flex flex-col gap-2">
        <h1 className="type-h1 text-text">Guías para alquilar sin inmobiliaria</h1>
        <p className="type-body text-text-muted">
          Lo que conviene saber antes de publicar o de buscar un alquiler de dueño directo.
        </p>
      </header>
      <ul className="flex flex-col gap-4">
        {GUIDES.map((guide) => (
          <li key={guide.slug}>
            <article className="flex flex-col gap-2 rounded-xl border border-border bg-card p-5 shadow-card">
              <p className="type-eyebrow text-primary">{GUIDE_AUDIENCE_LABELS[guide.audience]}</p>
              <h2 className="type-h3 text-text">
                <Link
                  href={guidePath(guide.slug)}
                  className="underline-offset-4 hover:text-primary hover:underline"
                >
                  {guide.title}
                </Link>
              </h2>
              <p className="type-small text-text-muted">{guide.description}</p>
            </article>
          </li>
        ))}
      </ul>
      <PublishCta />
      <JsonLd data={breadcrumbJsonLd(CRUMBS)} />
    </div>
  );
}

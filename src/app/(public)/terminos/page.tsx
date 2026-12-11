import type { Metadata } from "next";
import { LegalDocument } from "@/components/legal/legal-document";
import { TERMS_MARKDOWN } from "@/content/legal/terms";
import { legalIdentity } from "@/lib/legal-identity";
import { fillPlaceholders } from "@/lib/simple-markdown";

export const metadata: Metadata = {
  title: "Términos y condiciones",
  description: "Las reglas para publicar y buscar alquileres en AlquilaCerca.",
  alternates: { canonical: "/terminos" },
};

/** Términos y condiciones. Los datos de quien presta el servicio salen de la configuración. */
export default function TermsPage() {
  return (
    <LegalDocument
      title="Términos y condiciones de AlquilaCerca"
      subtitle="Vigentes desde el 11 de diciembre de 2026."
      markdown={fillPlaceholders(TERMS_MARKDOWN, legalIdentity())}
    />
  );
}

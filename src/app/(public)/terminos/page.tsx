import type { Metadata } from "next";
import { LegalDocument } from "@/components/legal/legal-document";
import { TERMS_MARKDOWN } from "@/content/legal/terms";
import { CONTACT_EMAIL } from "@/lib/contact";
import { fillPlaceholders } from "@/lib/simple-markdown";

export const metadata: Metadata = {
  title: "Términos y condiciones",
  description: "Las reglas para publicar y buscar alquileres en AlquilaCerca.",
  alternates: { canonical: "/terminos" },
};

export default function TermsPage() {
  return (
    <LegalDocument
      title="Términos y condiciones de AlquilaCerca"
      subtitle="Vigentes desde el 11 de diciembre de 2026."
      markdown={fillPlaceholders(TERMS_MARKDOWN, { email: CONTACT_EMAIL })}
    />
  );
}

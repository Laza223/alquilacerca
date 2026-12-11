import type { Metadata } from "next";
import { LegalDocument } from "@/components/legal/legal-document";
import { HELP_MARKDOWN } from "@/content/legal/help";
import { CONTACT_EMAIL } from "@/lib/contact";
import { fillPlaceholders } from "@/lib/simple-markdown";

export const metadata: Metadata = {
  title: "Ayuda",
  description: "Preguntas frecuentes sobre buscar y publicar alquileres en AlquilaCerca.",
  alternates: { canonical: "/ayuda" },
};

export default function HelpPage() {
  return (
    <LegalDocument
      title="Ayuda"
      markdown={fillPlaceholders(HELP_MARKDOWN, { email: CONTACT_EMAIL })}
    />
  );
}

import type { Metadata } from "next";
import { LegalDocument } from "@/components/legal/legal-document";
import { PRIVACY_MARKDOWN } from "@/content/legal/privacy";
import { getDb } from "@/db/client";
import { legalIdentity } from "@/lib/legal-identity";
import { fillPlaceholders } from "@/lib/simple-markdown";
import { getSetting } from "@/modules/settings";

export const metadata: Metadata = {
  title: "Política de privacidad",
  description: "Qué datos usa AlquilaCerca, para qué y cómo pedir verlos o borrarlos.",
  alternates: { canonical: "/privacidad" },
};

export const revalidate = 3600;

/** Política de privacidad y cookies. El plazo de los borradores sale de la configuración. */
export default async function PrivacyPage() {
  const draftDays = await getSetting("draft_retention_days", getDb());
  return (
    <LegalDocument
      title="Política de privacidad de AlquilaCerca"
      subtitle="Vigente desde el 11 de diciembre de 2026."
      markdown={fillPlaceholders(PRIVACY_MARKDOWN, {
        ...legalIdentity(),
        draftDays: String(draftDays),
      })}
    />
  );
}

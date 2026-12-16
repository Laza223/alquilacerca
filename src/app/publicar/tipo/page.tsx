import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TypeStep } from "@/components/publish/steps/type-step";
import { getDb } from "@/db/client";
import { findCurrentListing, isResumable } from "@/modules/listings/drafts";
import type { PropertyType } from "@/modules/listings/labels";
import { pathForSubmitted, readViewer, requireLoginIfExpired } from "../_lib/context";

export const metadata: Metadata = { title: "Publicar: tipo", robots: { index: false } };

/** P-21. Con `?nuevo=1` empieza un aviso nuevo aunque haya uno abierto. */
export default async function TypePage({
  searchParams,
}: {
  searchParams: Promise<{ nuevo?: string }>;
}) {
  const { nuevo } = await searchParams;
  const fresh = nuevo === "1";
  let current: PropertyType | null = null;
  if (!fresh) {
    const { viewer } = await readViewer();
    const listing = await findCurrentListing(getDb(), viewer);
    if (!listing) await requireLoginIfExpired(viewer);
    // Una ya publicada no traba: se elige el tipo de la siguiente.
    if (listing && isResumable(listing)) {
      const submitted = pathForSubmitted(listing);
      if (submitted) redirect(submitted);
      current = listing.propertyType;
    }
  }
  return <TypeStep current={current} fresh={fresh} />;
}

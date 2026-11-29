import type { Metadata } from "next";
import { TitleStep } from "@/components/publish/steps/title-step";
import { getDb } from "@/db/client";
import { proposedTitleFor } from "@/modules/listings/drafts";
import { loadStep } from "../_lib/context";

export const metadata: Metadata = { title: "Publicar: título", robots: { index: false } };

export default async function TitlePage() {
  const { listing } = await loadStep("title");
  const title = listing.title ?? (await proposedTitleFor(getDb(), listing));
  return (
    <TitleStep
      listingId={listing.id}
      propertyType={listing.propertyType}
      initial={{ title, description: listing.description ?? "" }}
    />
  );
}

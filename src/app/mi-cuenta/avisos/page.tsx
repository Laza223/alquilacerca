import { Megaphone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BackToAccount } from "@/components/account/back-link";
import { OwnerListingCard } from "@/components/owner/owner-listing-card";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { getDb } from "@/db/client";
import { requireUser } from "@/modules/auth/session";
import { listOwnerListings } from "@/modules/listings/owner";
import { OWNER_LISTINGS_PATH } from "./paths";

export const metadata: Metadata = { title: "Mis publicaciones" };

/** P-50: una tarjeta por aviso, con "Ya lo alquilé" como acción más visible. */
export default async function OwnerListingsPage() {
  const user = await requireUser(OWNER_LISTINGS_PATH);
  const listings = await listOwnerListings(getDb(), user.id);
  return (
    <>
      <BackToAccount />
      <div className="flex items-center justify-between gap-3">
        <h1 className="type-h1 text-text">Mis publicaciones</h1>
        {listings.length > 0 ? (
          <Button asChild variant="secondary" size="md">
            <Link href="/publicar/tipo?nuevo=1">Publicar otro</Link>
          </Button>
        ) : null}
      </div>
      {listings.length === 0 ? (
        <Empty className="border border-border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Megaphone className="text-primary" />
            </EmptyMedia>
            <EmptyTitle className="type-h3">Todavía no publicaste</EmptyTitle>
            <EmptyDescription className="type-body text-text-muted">
              Publicá tu propiedad y los interesados te escriben directo por WhatsApp.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild>
              <Link href="/publicar">Publicar mi propiedad</Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Tus publicaciones">
          {listings.map((listing) => (
            <li key={listing.id}>
              <OwnerListingCard listing={listing} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

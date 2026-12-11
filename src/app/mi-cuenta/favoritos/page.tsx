import { Heart } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BackToAccount } from "@/components/account/back-link";
import { UnavailableFavoriteRow } from "@/components/account/unavailable-favorite";
import { ListingGrid } from "@/components/listing/listing-grid";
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
import { listFavoriteListings } from "@/modules/listings/public";

export const metadata: Metadata = { title: "Favoritos" };

/** P-41: avisos guardados. Los que ya no están disponibles van atenuados, con "Quitar". */
export default async function FavoritesPage() {
  const user = await requireUser("/mi-cuenta/favoritos");
  const { available, unavailable } = await listFavoriteListings(getDb(), user.id);

  return (
    <>
      <BackToAccount />
      <h1 className="type-h1 text-text">Favoritos</h1>
      {available.length === 0 && unavailable.length === 0 ? (
        <Empty className="border border-border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Heart className="text-primary" />
            </EmptyMedia>
            <EmptyTitle className="type-h3">Todavía no guardaste propiedades</EmptyTitle>
            <EmptyDescription className="type-body text-text-muted">
              Tocá el corazón de una propiedad para tenerla a mano acá.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild>
              <Link href="/buscar">Buscar alquileres</Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : null}
      {available.length > 0 ? (
        <ListingGrid listings={available} label="Propiedades guardadas" />
      ) : null}
      {unavailable.length > 0 ? (
        <section aria-labelledby="no-disponibles" className="flex flex-col gap-3">
          <h2 id="no-disponibles" className="type-h3 text-text">
            Ya no están disponibles
          </h2>
          <ul className="flex flex-col gap-2">
            {unavailable.map((favorite) => (
              <li key={favorite.code}>
                <UnavailableFavoriteRow favorite={favorite} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

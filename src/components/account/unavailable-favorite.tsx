"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { removeFavoriteAction } from "@/app/mi-cuenta/actions";
import { Button } from "@/components/ui/button";
import { PROPERTY_TYPE_LABELS } from "@/modules/listings/labels";
import type { UnavailableFavorite } from "@/modules/listings/public";

/** Un favorito que ya no está disponible: atenuado, sin foto, con la opción de quitarlo. */
export function UnavailableFavoriteRow({ favorite }: { favorite: UnavailableFavorite }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const zone = favorite.zone.neighborhoodName
    ? `${favorite.zone.neighborhoodName}, ${favorite.zone.localityName}`
    : favorite.zone.localityName;
  return (
    <div
      className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4"
      data-testid="unavailable-favorite"
    >
      <div className="flex min-w-0 flex-1 flex-col opacity-70">
        <p className="truncate type-body font-medium text-text">{favorite.title}</p>
        <p className="type-small text-text-muted">
          {PROPERTY_TYPE_LABELS[favorite.propertyType].singular} · {zone} · Ya no está disponible
        </p>
      </div>
      <Button
        variant="danger"
        size="md"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          await removeFavoriteAction(favorite.code);
          router.refresh();
        }}
      >
        Quitar
      </Button>
    </div>
  );
}

"use client";

import { Heart } from "lucide-react";
import { ComingSoonSheet } from "./coming-soon-sheet";

/** Corazón sobre la foto. En M1 abre la hoja "Muy pronto"; los favoritos llegan en M4. */
export function FavoriteButton({ label }: { label: string }) {
  return (
    <ComingSoonSheet kind="favorite">
      <button
        type="button"
        aria-label={`Guardar ${label}`}
        className="inline-flex size-11 cursor-pointer items-center justify-center rounded-full bg-bg/90 text-text shadow-soft transition-colors hover:text-primary"
      >
        <Heart className="size-5" aria-hidden />
      </button>
    </ComingSoonSheet>
  );
}

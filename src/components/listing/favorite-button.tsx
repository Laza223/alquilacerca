"use client";

import { cn } from "cn";
import { Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFavorites } from "./favorites-provider";

/**
 * Guardar un aviso en favoritos. `icon`: corazón sobre la foto de la tarjeta.
 * `text`: botón de texto en la cabecera de la ficha.
 */
export function FavoriteButton({
  code,
  label,
  variant = "icon",
}: {
  code: number;
  label: string;
  variant?: "icon" | "text";
}) {
  const { isSaved, toggle } = useFavorites();
  const saved = isSaved(code);

  if (variant === "text") {
    return (
      <Button
        variant="text"
        size="md"
        aria-pressed={saved}
        onClick={() => toggle(code)}
        data-testid="favorite-button"
      >
        <Heart
          className={cn("size-5", saved && "animate-heart-pop fill-current text-favorite")}
          aria-hidden
        />
        {saved ? "Guardado" : "Guardar"}
      </Button>
    );
  }

  return (
    <button
      type="button"
      aria-label={saved ? `Quitar ${label} de favoritos` : `Guardar ${label}`}
      aria-pressed={saved}
      onClick={() => toggle(code)}
      className={cn(
        "inline-flex size-11 cursor-pointer items-center justify-center rounded-full bg-card/90 shadow-soft transition-[transform,color,background-color] duration-150 hover:bg-card active:scale-[0.94]",
        saved ? "text-favorite" : "text-text hover:text-favorite",
      )}
    >
      <Heart className={cn("size-5", saved && "animate-heart-pop fill-current")} aria-hidden />
    </button>
  );
}

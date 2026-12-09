"use client";

import { Share2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * Compartir: usa el menú del celular si existe; si no, copia el enlace. Sin `url`, comparte la
 * página actual.
 */
export function ShareButton({ title, url: target }: { title: string; url?: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = target ? new URL(target, window.location.origin).toString() : window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        // La persona cerró el menú: no hace falta avisar nada.
        return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };
  return (
    <Button variant="text" size="md" onClick={share}>
      <Share2 aria-hidden />
      <span aria-live="polite">{copied ? "Enlace copiado" : "Compartir"}</span>
    </Button>
  );
}

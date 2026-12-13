"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { MapUnavailable } from "@/components/ui/map-unavailable";
import type { GeoPoint } from "@/db/schema/types";

const ZoneMapCanvas = dynamic(() => import("./zone-map-canvas"), {
  ssr: false,
  loading: () => <MapPlaceholder text="Cargando mapa…" />,
});

function MapPlaceholder({ text }: { text: string }) {
  return (
    <div className="flex size-full items-center justify-center bg-surface type-small text-text-muted">
      {text}
    </div>
  );
}

type ZoneMapProps = {
  /** Centro del círculo: el punto público, nunca el real. */
  center: GeoPoint;
  /** Solo si el dueño activó "Mostrar la dirección exacta". */
  exactPoint?: GeoPoint | null;
  label: string;
};

/**
 * Mapa de zona: círculo de 400 metros sobre el punto público, sin pin.
 * MapLibre se descarga recién cuando el mapa está por entrar en pantalla:
 * así no pesa en la carga de la ficha.
 */
export function ZoneMap({ center, exactPoint, label }: ZoneMapProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const markUnavailable = useCallback(() => setUnavailable(true), []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: "400px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (unavailable) {
    return <MapUnavailable>No pudimos mostrar el mapa en este navegador.</MapUnavailable>;
  }

  return (
    <div
      ref={ref}
      className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-border sm:aspect-[16/9]"
      data-testid="zone-map"
      data-map-loaded={near ? "true" : "false"}
    >
      {near ? (
        <ZoneMapCanvas
          center={center}
          exactPoint={exactPoint ?? null}
          label={label}
          onUnavailable={markUnavailable}
        />
      ) : (
        <MapPlaceholder text="El mapa se carga al llegar acá" />
      )}
    </div>
  );
}

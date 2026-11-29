"use client";

import { MapPin } from "lucide-react";
import dynamic from "next/dynamic";
import type { GeoPoint } from "@/db/schema/types";

const LocationMapCanvas = dynamic(() => import("./location-map-canvas"), {
  ssr: false,
  loading: () => (
    <div className="flex size-full items-center justify-center bg-surface type-small text-text-muted">
      Cargando mapa…
    </div>
  ),
});

type Props = {
  center: GeoPoint;
  zoom: number;
  onMove: (point: GeoPoint) => void;
};

/** Mapa con el pin fijo en el centro (P-22). El dueño mueve el mapa hasta dejar el pin en su casa. */
export function LocationMap({ center, zoom, onMove }: Props) {
  return (
    <div
      className="relative aspect-square w-full overflow-hidden rounded-xl border border-border sm:aspect-[4/3]"
      role="group"
      aria-label="Mapa para ubicar la propiedad. Mové el mapa hasta que el pin quede sobre la propiedad."
      data-testid="location-map"
    >
      <LocationMapCanvas center={center} zoom={zoom} onMove={onMove} />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        {/* La punta del pin marca el centro exacto del mapa. */}
        <MapPin
          className="size-10 -translate-y-1/2 fill-primary text-bg drop-shadow"
          strokeWidth={1.5}
          aria-hidden
        />
      </div>
    </div>
  );
}

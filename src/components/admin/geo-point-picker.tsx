"use client";

import { useState } from "react";
import { LocationMap } from "@/components/publish/location-map";
import type { GeoPoint } from "@/db/schema/types";

/**
 * Selector de punto para admin: el mapa de la publicación (`LocationMap`) con las coordenadas a la
 * vista. Se mueve el mapa hasta dejar el pin en el lugar. El mapa arranca donde estaba el valor
 * al montarse; moverlo después no lo vuelve a centrar.
 */
export function GeoPointPicker({
  label,
  value,
  onChange,
  zoom = 13,
}: {
  label: string;
  value: GeoPoint;
  onChange: (point: GeoPoint) => void;
  zoom?: number;
}) {
  const [start] = useState(value);
  return (
    <div className="flex flex-col gap-2">
      <p className="font-medium text-text">{label}</p>
      <LocationMap center={start} zoom={zoom} onMove={onChange} />
      <p className="type-small text-text-muted tabular-nums">
        Mové el mapa hasta que el pin quede en el centro. Ahora: {value.lat.toFixed(5)},{" "}
        {value.lng.toFixed(5)}
      </p>
    </div>
  );
}

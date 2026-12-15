"use client";

import { ChevronDown, MapPin } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { localityPath } from "@/lib/slugs";
import { findNearestLocality, type GeoLocality } from "@/modules/geo/nearest-locality";

type LocalitySelectProps = {
  localities: readonly GeoLocality[];
  className?: string;
};

/**
 * Selector de localidad en la portada. Al entrar pide ubicación al navegador; si la persona acepta
 * y está dentro de una localidad activa, autocompleta esa localidad. Si la rechaza o está fuera de
 * cobertura, queda sin selección.
 */
export function LocalitySelect({ localities, className }: LocalitySelectProps) {
  const router = useRouter();
  const id = useId();
  const [selectedPath, setSelectedPath] = useState("");
  const userSelectedRef = useRef(false);

  useEffect(() => {
    if (localities.length === 0) return;
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) return;

    let cancelled = false;
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (cancelled || userSelectedRef.current) return;
        const matched = findNearestLocality(
          { lat: position.coords.latitude, lng: position.coords.longitude },
          localities,
        );
        if (matched) {
          setSelectedPath(localityPath(matched.provinceSlug, matched.slug));
        }
      },
      () => {
        // Si no permite ubicación o no se puede obtener, dejamos el select vacío sin molestar.
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );

    return () => {
      cancelled = true;
    };
  }, [localities]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedPath) return;
    router.push(selectedPath);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={cn("flex w-full flex-col gap-2 sm:flex-row sm:items-center", className)}
    >
      <div className="relative flex-1">
        <label htmlFor={id} className="sr-only">
          Elegí tu localidad
        </label>
        <MapPin
          className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-text-muted"
          aria-hidden
        />
        <select
          id={id}
          name="localidad"
          value={selectedPath}
          onChange={(event) => {
            userSelectedRef.current = true;
            setSelectedPath(event.target.value);
          }}
          className="h-12 w-full appearance-none rounded-lg border border-border-strong bg-card pr-10 pl-10 text-base text-text shadow-card transition-[border-color,box-shadow] duration-150 outline-none focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15"
        >
          <option value="">Elegí tu localidad</option>
          {localities.map((locality) => (
            <option
              key={`${locality.provinceSlug}/${locality.slug}`}
              value={localityPath(locality.provinceSlug, locality.slug)}
            >
              {locality.name}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-text-muted"
          aria-hidden
        />
      </div>
      <Button type="submit" size="lg" disabled={!selectedPath} className="w-full sm:w-auto">
        Ver alquileres
      </Button>
    </form>
  );
}

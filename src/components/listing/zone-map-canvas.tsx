"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import * as maplibregl from "maplibre-gl";
import { useEffect, useRef } from "react";
import type { GeoPoint } from "@/db/schema/types";
import { reportError } from "@/lib/sentry-client";
import { circlePolygon } from "@/modules/geo/circle";
import { ZONE_CIRCLE_RADIUS_M } from "@/modules/geo/public-point";

/** Estilo claro de OpenFreeMap: sin costo por uso y sin clave. */
const MAP_STYLE = "https://tiles.openfreemap.org/styles/positron";
const PRIMARY = "#0F766E";
/** Copiado al levantar o compilar (scripts/copy-maplibre-worker.mjs): Next.js lo cambia de lugar. */
const WORKER_URL = "/vendor/maplibre-gl-worker.mjs";

type Props = {
  center: GeoPoint;
  exactPoint: GeoPoint | null;
  label: string;
  /** El navegador no pudo crear el mapa. */
  onUnavailable: () => void;
};

export default function ZoneMapCanvas({ center, exactPoint, label, onUnavailable }: Props) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!container.current) return;
    if (maplibregl.getWorkerUrl() !== WORKER_URL) maplibregl.setWorkerUrl(WORKER_URL);
    const ring = circlePolygon(center, ZONE_CIRCLE_RADIUS_M);
    const bounds = ring.reduce(
      (b, [lng, lat]) => b.extend([lng, lat]),
      new maplibregl.LngLatBounds([center.lng, center.lat], [center.lng, center.lat]),
    );
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: container.current,
        style: MAP_STYLE,
        bounds,
        fitBoundsOptions: { padding: 32 },
        cooperativeGestures: true,
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
      });
    } catch (error) {
      reportError(error);
      onUnavailable();
      return;
    }
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.on("load", () => {
      map.addSource("zona", {
        type: "geojson",
        data: {
          type: "Feature",
          properties: {},
          geometry: { type: "Polygon", coordinates: [ring] },
        },
      });
      map.addLayer({
        id: "zona-relleno",
        type: "fill",
        source: "zona",
        paint: { "fill-color": PRIMARY, "fill-opacity": 0.18 },
      });
      map.addLayer({
        id: "zona-borde",
        type: "line",
        source: "zona",
        paint: { "line-color": PRIMARY, "line-width": 2 },
      });
      container.current?.setAttribute("data-circle", "true");
    });
    let marker: maplibregl.Marker | null = null;
    if (exactPoint) {
      marker = new maplibregl.Marker({ color: PRIMARY })
        .setLngLat([exactPoint.lng, exactPoint.lat])
        .addTo(map);
    }
    return () => {
      marker?.remove();
      map.remove();
    };
  }, [center, exactPoint, onUnavailable]);

  return <div ref={container} className="size-full" role="region" aria-label={label} />;
}

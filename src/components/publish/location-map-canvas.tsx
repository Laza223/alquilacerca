"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import * as maplibregl from "maplibre-gl";
import { useEffect, useRef } from "react";
import type { GeoPoint } from "@/db/schema/types";
import { reportError } from "@/lib/sentry-client";

const MAP_STYLE = "https://tiles.openfreemap.org/styles/positron";
const WORKER_URL = "/vendor/maplibre-gl-worker.mjs";

type Props = {
  /** Dónde arranca el mapa. Cambiarlo (otra localidad o barrio) lo mueve. */
  center: GeoPoint;
  zoom: number;
  onMove: (point: GeoPoint) => void;
  /** El navegador no pudo crear el mapa. */
  onUnavailable: () => void;
};

/** Mapa del paso de ubicación: el pin queda fijo en el centro y se ubica moviendo el mapa. */
export default function LocationMapCanvas({ center, zoom, onMove, onUnavailable }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const onMoveRef = useRef(onMove);
  /** Los movimientos que hace el código (cambiar de barrio) no cuentan como ubicar el pin. */
  const programmatic = useRef(false);
  useEffect(() => {
    onMoveRef.current = onMove;
  }, [onMove]);

  useEffect(() => {
    if (!container.current) return;
    if (maplibregl.getWorkerUrl() !== WORKER_URL) maplibregl.setWorkerUrl(WORKER_URL);
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: container.current,
        style: MAP_STYLE,
        center: [center.lng, center.lat],
        zoom,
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
    map.on("moveend", () => {
      if (programmatic.current) return;
      const { lng, lat } = map.getCenter();
      onMoveRef.current({ lat, lng });
      // Para las pruebas: el punto recién existe cuando termina el movimiento (el teclado anima
      // 300 ms). Guardar antes manda el punto vacío.
      container.current?.setAttribute("data-moved", "true");
    });
    map.on("load", () => container.current?.setAttribute("data-ready", "true"));
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
    // El mapa se crea una sola vez; los cambios de centro se aplican abajo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const current = map.getCenter();
    if (Math.abs(current.lat - center.lat) < 1e-7 && Math.abs(current.lng - center.lng) < 1e-7) {
      return;
    }
    programmatic.current = true;
    container.current?.removeAttribute("data-moved");
    map.jumpTo({ center: [center.lng, center.lat], zoom });
    programmatic.current = false;
  }, [center.lat, center.lng, zoom]);

  return <div ref={container} className="size-full" data-testid="location-map-canvas" />;
}

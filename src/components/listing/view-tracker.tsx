"use client";

import { useEffect } from "react";

/**
 * Cuenta una visita a la ficha, una vez por sesión del navegador. Va desde el navegador
 * porque la ficha está en caché. El servidor descarta los programas automáticos.
 */
export function ViewTracker({ code }: { code: number }) {
  useEffect(() => {
    const key = `visto:${code}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // Sin sessionStorage (modo privado estricto): se cuenta igual.
    }
    const url = `/api/avisos/${code}/visita`;
    if (!navigator.sendBeacon?.(url)) {
      void fetch(url, { method: "POST", keepalive: true }).catch(() => undefined);
    }
  }, [code]);
  return null;
}

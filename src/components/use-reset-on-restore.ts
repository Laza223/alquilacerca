"use client";

import { useEffect } from "react";

/**
 * Al volver con "atrás" desde otro sitio (Mercado Pago, Google), el navegador puede mostrar la
 * pantalla tal como quedó, con el botón todavía apagado. Ese es el momento de volver a habilitarlo.
 */
export function useResetOnRestore(reset: () => void) {
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) reset();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, [reset]);
}

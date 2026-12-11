"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Cada cuánto se vuelve a leer el estado de la orden, y durante cuánto tiempo. */
const INTERVAL_MS = 3_000;
const MAX_MS = 60_000;

/**
 * P-31 "Estamos confirmando tu pago": vuelve a pedir la página (que lee la orden en la base)
 * durante un minuto. No cambia nada: solo mira.
 */
export function PaymentStatusRefresher({
  outcome = "tu publicación se publica sola",
}: {
  /** Qué pasa solo si el pago se aprobó ("tu aviso se publica solo"). */
  outcome?: string;
}) {
  const router = useRouter();
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      if (Date.now() - startedAt >= MAX_MS) {
        window.clearInterval(timer);
        setGaveUp(true);
        return;
      }
      router.refresh();
    }, INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [router]);

  return gaveUp ? (
    <p role="status" className="type-small text-text-muted">
      Está tardando más de lo normal. No hace falta que esperes acá: si el pago se aprobó, {outcome}{" "}
      y te llega un email.
    </p>
  ) : (
    <p role="status" aria-live="polite" className="type-small text-text-muted">
      Esta página se actualiza sola.
    </p>
  );
}

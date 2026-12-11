"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import {
  CONSENT_CHANGED_EVENT,
  CONSENT_OPEN_EVENT,
  readConsent,
  saveConsent,
  type Consent,
} from "@/lib/consent";
import { applyConsent } from "./posthog-client";

function subscribe(onChange: () => void) {
  window.addEventListener(CONSENT_CHANGED_EVENT, onChange);
  return () => window.removeEventListener(CONSENT_CHANGED_EVENT, onChange);
}

/**
 * Pregunta una vez por las cookies de medición. Rechazar es tan fácil como aceptar: dos botones
 * iguales. Desde el pie se puede volver a abrir.
 */
export function CookieBanner() {
  // En el servidor no se sabe qué eligió: no se dibuja, para no parpadear.
  const consent = useSyncExternalStore<Consent | null | "server">(
    subscribe,
    readConsent,
    () => "server",
  );
  const [reopened, setReopened] = useState(false);

  useEffect(() => {
    const open = () => setReopened(true);
    window.addEventListener(CONSENT_OPEN_EVENT, open);
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, open);
  }, []);

  if (consent === "server" || (consent !== null && !reopened)) return null;

  function choose(value: Consent) {
    saveConsent(value);
    applyConsent(value);
    setReopened(false);
  }

  return (
    <section
      aria-label="Cookies"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-card/95 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-soft backdrop-blur"
    >
      <div className="mx-auto flex w-full max-w-content flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <p className="type-caption font-normal text-text-muted sm:type-small">
          Usamos cookies necesarias y, si aceptás, medimos el uso del sitio (datos procesados fuera
          de la Argentina).{" "}
          <Link
            href="/privacidad#cookies"
            className="font-medium text-text underline underline-offset-4 hover:text-primary"
          >
            Más información
          </Link>
        </p>
        {/* Dos botones iguales (pantallas.md): ninguno empuja a aceptar. */}
        <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex">
          <Button variant="secondary" size="md" onClick={() => choose("rejected")}>
            Rechazar
          </Button>
          <Button variant="secondary" size="md" onClick={() => choose("accepted")}>
            Aceptar
          </Button>
        </div>
      </div>
    </section>
  );
}

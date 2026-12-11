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
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-bg px-4 py-3 shadow-soft"
    >
      <div className="mx-auto flex w-full max-w-form flex-col gap-3">
        <p className="type-small text-text">
          Usamos cookies necesarias para que el sitio funcione. Si aceptás, también medimos cómo se
          usa, con un proveedor que guarda esos datos fuera de la Argentina.{" "}
          <Link href="/privacidad#cookies" className="text-primary underline underline-offset-4">
            Más información
          </Link>
        </p>
        <div className="grid grid-cols-2 gap-3">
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

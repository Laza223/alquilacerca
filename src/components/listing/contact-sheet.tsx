"use client";

/**
 * Contacto por WhatsApp (P-60). Un proveedor por ficha: el botón de la columna, el de la barra
 * fija y cualquier otro abren la misma hoja.
 *
 * Sin sesión, primero el login contextual (P-62); al volver, la hoja se abre sola. La hoja pasa
 * la verificación anti-bot, pide el enlace a /api/contact y recién ahí muestra "Abrir WhatsApp"
 * como un enlace común (un toque de la persona, que funciona en los navegadores internos).
 * El número del dueño nunca está en la página: solo viaja en esa respuesta.
 */
import { Turnstile } from "@marsidev/react-turnstile";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { useAuthAction, useTurnstileSiteKey } from "@/components/auth/login-sheet";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { formatWait } from "@/lib/dates";
import { ScamNotice } from "./scam-notice";
import { WhatsAppIcon } from "./whatsapp-icon";

type Phase =
  | { kind: "verifying" }
  | { kind: "loading" }
  | { kind: "ready"; url: string }
  | { kind: "error"; code: string; message: string; retryable: boolean };

const ContactContext = createContext<(() => void) | null>(null);

const REASON = "Ingresá para ver el WhatsApp del dueño";

function errorPhase(code: string, message: string | undefined, retryAfter?: number): Phase {
  switch (code) {
    case "rate_limited":
      return {
        kind: "error",
        code,
        retryable: false,
        message: `Hiciste muchos contactos seguidos. Esperá ${formatWait(retryAfter ?? 60)} y probá de nuevo.`,
      };
    case "unavailable":
      return {
        kind: "error",
        code,
        retryable: false,
        message: "Esta propiedad ya no está disponible.",
      };
    case "banned":
      return {
        kind: "error",
        code,
        retryable: false,
        message: message ?? "Tu cuenta está suspendida y no puede contactar dueños.",
      };
    default:
      return {
        kind: "error",
        code,
        retryable: true,
        message: message ?? "No pudimos preparar el contacto. Probá de nuevo.",
      };
  }
}

export function ContactProvider({ code, children }: { code: number; children: ReactNode }) {
  const siteKey = useTurnstileSiteKey();
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "verifying" });
  const [attempt, setAttempt] = useState(0);

  const begin = useCallback(() => {
    setPhase({ kind: "verifying" });
    setAttempt((value) => value + 1);
    setOpen(true);
  }, []);

  const start = useAuthAction("contactar", REASON, begin);

  async function requestLink(token: string) {
    setPhase({ kind: "loading" });
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, turnstileToken: token }),
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as {
        whatsappUrl?: string;
        code?: string;
        message?: string;
        retryAfterSeconds?: number;
      };
      if (response.ok && data.whatsappUrl) {
        setPhase({ kind: "ready", url: data.whatsappUrl });
        return;
      }
      if (data.code === "login") {
        setOpen(false);
        start();
        return;
      }
      setPhase(errorPhase(data.code ?? "error", data.message, data.retryAfterSeconds));
    } catch {
      setPhase(
        errorPhase("network", "No pudimos conectarnos. Revisá tu conexión y probá de nuevo."),
      );
    }
  }

  const waiting = phase.kind === "verifying" || phase.kind === "loading";

  return (
    <ContactContext.Provider value={() => start()}>
      {children}
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent aria-describedby="contact-sheet-description">
          <div className="mx-auto flex w-full max-w-form flex-col gap-4 overflow-y-auto px-4 pb-6">
            <DrawerHeader className="px-0">
              <DrawerTitle className="type-h2">Antes de escribirle al dueño</DrawerTitle>
              <DrawerDescription
                id="contact-sheet-description"
                className="type-body text-text-muted"
              >
                Se abre WhatsApp con un mensaje ya escrito que nombra esta propiedad.
              </DrawerDescription>
            </DrawerHeader>
            <ScamNotice />

            {phase.kind === "ready" ? (
              <Button asChild variant="whatsapp" block>
                <a
                  href={phase.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="open-whatsapp"
                >
                  <WhatsAppIcon />
                  Abrir WhatsApp
                </a>
              </Button>
            ) : null}

            {waiting ? (
              <>
                <Button variant="whatsapp" block disabled aria-disabled>
                  <WhatsAppIcon />
                  Preparando el contacto…
                </Button>
                <div className="min-h-[65px]" aria-label="Verificación anti-bot">
                  {siteKey ? (
                    <Turnstile
                      key={attempt}
                      siteKey={siteKey}
                      options={{ language: "es", size: "flexible", theme: "light" }}
                      onSuccess={(token) => void requestLink(token)}
                      onError={() =>
                        setPhase(
                          errorPhase("captcha", "No pudimos verificar que no seas un robot."),
                        )
                      }
                      onExpire={() => setAttempt((value) => value + 1)}
                    />
                  ) : (
                    <p className="type-small text-danger">
                      Falta configurar la verificación anti-bot.
                    </p>
                  )}
                </div>
              </>
            ) : null}

            {phase.kind === "error" ? (
              <div className="flex flex-col gap-3" role="alert">
                <p className="type-body text-text" data-testid="contact-error">
                  {phase.message}
                </p>
                {phase.retryable ? (
                  <Button block onClick={begin}>
                    Reintentar
                  </Button>
                ) : (
                  <Button variant="secondary" block onClick={() => setOpen(false)}>
                    Entendido
                  </Button>
                )}
              </div>
            ) : null}
          </div>
        </DrawerContent>
      </Drawer>
    </ContactContext.Provider>
  );
}

/** Botón "Contactar por WhatsApp". Tiene que estar dentro de `ContactProvider`. */
export function ContactButton({ block }: { block?: boolean }) {
  const startContact = useContext(ContactContext);
  return (
    <Button
      variant="whatsapp"
      size="lg"
      block={block}
      onClick={() => startContact?.()}
      disabled={!startContact}
    >
      <WhatsAppIcon />
      Contactar por WhatsApp
    </Button>
  );
}

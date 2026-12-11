"use client";

/**
 * Reportar un aviso (P-61). Pide sesión primero; después, motivo, comentario opcional y la
 * verificación anti-bot. Una persona reporta un aviso una sola vez.
 */
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { Flag } from "lucide-react";
import { useId, useRef, useState } from "react";
import { reportListingAction } from "@/app/(public)/actions";
import { useAuthAction, useTurnstileSiteKey } from "@/components/auth/login-sheet";
import { track } from "@/components/tracking/track";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  REPORT_COMMENT_MAX,
  REPORT_REASON_LABELS,
  REPORT_REASONS,
  type ReportReason,
} from "@/modules/moderation/report-reasons";

type Phase = "form" | "sending" | "done" | "already";

export function ReportButton({ code }: { code: number }) {
  const siteKey = useTurnstileSiteKey();
  const id = useId();
  const turnstile = useRef<TurnstileInstance>(null);
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("form");
  const [reason, setReason] = useState<ReportReason | "">("");
  const [comment, setComment] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const start = useAuthAction("reportar", "Ingresá para reportar esta propiedad", () => {
    setPhase("form");
    setError(null);
    setOpen(true);
  });

  async function send() {
    if (!reason) {
      setError("Elegí un motivo.");
      return;
    }
    if (!token) {
      setError("Esperá un segundo a que termine la verificación y probá de nuevo.");
      return;
    }
    setPhase("sending");
    setError(null);
    const result = await reportListingAction({
      code,
      reason,
      comment: comment.trim() || undefined,
      turnstileToken: token,
    });
    setToken(null);
    turnstile.current?.reset();
    if (result.ok) {
      track("report_sent", { reason });
      setPhase("done");
      return;
    }
    if (result.code === "already_reported") {
      setPhase("already");
      return;
    }
    if (result.code === "login") {
      setOpen(false);
      start();
      return;
    }
    setPhase("form");
    setError(result.message);
  }

  return (
    <>
      <Button
        variant="text"
        size="md"
        className="text-text-muted"
        onClick={() => start()}
        data-testid="report-button"
      >
        <Flag aria-hidden />
        Reportar esta propiedad
      </Button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent aria-describedby={`${id}-description`}>
          <div className="mx-auto flex w-full max-w-form flex-col gap-4 overflow-y-auto px-4 pb-6">
            <DrawerHeader className="px-0">
              <DrawerTitle className="type-h2">
                {phase === "done" || phase === "already"
                  ? "Gracias por avisarnos"
                  : "Reportar esta propiedad"}
              </DrawerTitle>
              <DrawerDescription id={`${id}-description`} className="type-body text-text-muted">
                {phase === "done"
                  ? "Lo vamos a revisar. Si junta varios reportes, deja de mostrarse mientras lo miramos."
                  : phase === "already"
                    ? "Ya reportaste esta propiedad. La estamos mirando."
                    : "Contanos qué pasa. El dueño no sabe quién lo reportó."}
              </DrawerDescription>
            </DrawerHeader>

            {phase === "done" || phase === "already" ? (
              <Button block onClick={() => setOpen(false)}>
                Listo
              </Button>
            ) : (
              <form
                className="flex flex-col gap-4"
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  void send();
                }}
              >
                <fieldset className="flex flex-col gap-1">
                  <legend className="mb-2 type-body font-medium text-text">Motivo</legend>
                  <RadioGroup
                    value={reason}
                    onValueChange={(value) => setReason(value as ReportReason)}
                    aria-label="Motivo del reporte"
                  >
                    {REPORT_REASONS.map((value) => (
                      <label
                        key={value}
                        htmlFor={`${id}-${value}`}
                        className="flex min-h-11 cursor-pointer items-center gap-3 text-text"
                      >
                        <RadioGroupItem id={`${id}-${value}`} value={value} />
                        {REPORT_REASON_LABELS[value]}
                      </label>
                    ))}
                  </RadioGroup>
                </fieldset>
                <div className="flex flex-col gap-1">
                  <label htmlFor={`${id}-comment`} className="type-body font-medium text-text">
                    Comentario (opcional)
                  </label>
                  <textarea
                    id={`${id}-comment`}
                    value={comment}
                    maxLength={REPORT_COMMENT_MAX}
                    onChange={(event) => setComment(event.target.value)}
                    rows={3}
                    className="min-h-24 w-full rounded-lg border border-border bg-bg px-3 py-2 text-base text-text outline-none focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-solid"
                  />
                  <p className="text-right type-small text-text-muted tabular-nums">
                    {comment.length}/{REPORT_COMMENT_MAX}
                  </p>
                </div>
                <div className="min-h-[65px]" aria-label="Verificación anti-bot">
                  {siteKey && open ? (
                    <Turnstile
                      ref={turnstile}
                      siteKey={siteKey}
                      options={{ language: "es", size: "flexible", theme: "light" }}
                      onSuccess={setToken}
                      onExpire={() => setToken(null)}
                      onError={() => setToken(null)}
                    />
                  ) : null}
                </div>
                {error ? (
                  <p role="alert" className="type-small text-danger">
                    {error}
                  </p>
                ) : null}
                <Button type="submit" block disabled={phase === "sending"}>
                  {phase === "sending" ? "Enviando…" : "Enviar reporte"}
                </Button>
              </form>
            )}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}

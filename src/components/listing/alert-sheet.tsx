"use client";

/**
 * Crear una alerta (P-63): los filtros puestos en palabras, la frecuencia y confirmar.
 * Se puede mirar sin sesión; al confirmar, si falta, se abre el login y la alerta se crea sola
 * con la frecuencia elegida. Sin localidad (home, Mi cuenta), primero se elige una.
 * Va una sola por página.
 */
import { Bell, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { cn } from "cn";
import { createAlertAction } from "@/app/(public)/actions";
import { useAuthAction } from "@/components/auth/login-sheet";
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
  ALERT_FREQUENCY_LABELS,
  describeAlert,
  type AlertCriteria,
  type AlertFrequency,
} from "@/modules/alerts/describe";

export type AlertLocalityOption = { provinceSlug: string; slug: string; name: string };

type Props = {
  /** Filtros de la alerta. `null`: la persona elige la localidad en la hoja. */
  criteria: AlertCriteria | null;
  /** Los filtros en palabras, armados en el servidor con los nombres de la zona. */
  description?: string[];
  /** Había filtros que una alerta no guarda (precio mínimo, garantía, etc.). */
  ignoredFilters?: boolean;
  localities?: AlertLocalityOption[];
  label?: string;
  variant?: "primary" | "secondary" | "text";
  block?: boolean;
  className?: string;
};

type Result =
  { kind: "idle" } | { kind: "sending" } | { kind: "done" } | { kind: "error"; message: string };

function isFrequency(value: string | undefined): value is AlertFrequency {
  return value === "instant" || value === "daily";
}

export function AlertButton({
  criteria,
  description,
  ignoredFilters = false,
  localities = [],
  label = "Avisame cuando haya algo nuevo",
  variant = "secondary",
  block,
  className,
}: Props) {
  const id = useId();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [frequency, setFrequency] = useState<AlertFrequency>("instant");
  const [localitySlug, setLocalitySlug] = useState("");
  const [result, setResult] = useState<Result>({ kind: "idle" });

  const picked = localities.find((option) => option.slug === localitySlug);
  const words = criteria
    ? (description ?? [])
    : picked
      ? describeAlert({ localityName: picked.name })
      : [];

  async function create(chosen: AlertFrequency, locality?: string) {
    const target: AlertCriteria | null = criteria
      ? criteria
      : (() => {
          const option = localities.find((item) => item.slug === locality);
          return option ? { provinceSlug: option.provinceSlug, localitySlug: option.slug } : null;
        })();
    if (!target) {
      setResult({ kind: "error", message: "Elegí una localidad." });
      return;
    }
    setOpen(true);
    setResult({ kind: "sending" });
    const response = await createAlertAction({ ...target, frequency: chosen });
    if (response.ok) {
      track("alert_created", { frequency: chosen });
      setResult({ kind: "done" });
      router.refresh();
    } else {
      setResult({ kind: "error", message: response.message });
    }
  }

  const confirm = useAuthAction("alerta", "Ingresá para recibir alertas por email", (intent) => {
    const chosen = isFrequency(intent.frequency) ? intent.frequency : frequency;
    if (intent.locality) setLocalitySlug(intent.locality);
    void create(chosen, intent.locality ?? localitySlug);
  });

  return (
    <>
      <Button
        variant={variant}
        size="md"
        block={block}
        className={cn(
          "h-auto min-h-11 max-w-full py-2 text-center leading-snug whitespace-normal",
          className,
        )}
        onClick={() => {
          setResult({ kind: "idle" });
          setOpen(true);
        }}
        data-testid="alert-button"
      >
        <Bell aria-hidden />
        <span>{label}</span>
      </Button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent aria-describedby={`${id}-description`}>
          <div className="mx-auto flex w-full max-w-form flex-col gap-4 overflow-y-auto px-4 pb-6">
            <DrawerHeader className="px-0">
              <DrawerTitle className="type-h2">
                {result.kind === "done" ? "Listo, te vamos a avisar" : "Avisame por email"}
              </DrawerTitle>
              <DrawerDescription id={`${id}-description`} className="type-body text-text-muted">
                {result.kind === "done"
                  ? "Cuando entre una propiedad que coincida, te llega un email. Podés pausarla o borrarla cuando quieras."
                  : "Te mandamos un email cuando entre una propiedad con estos filtros."}
              </DrawerDescription>
            </DrawerHeader>

            {result.kind === "done" ? (
              <div className="flex flex-col gap-3">
                <p className="flex items-center gap-2 type-body text-text">
                  <CheckCircle2 className="size-5 text-success" aria-hidden />
                  {words.join(" · ")}
                </p>
                <Button asChild variant="secondary" block>
                  <Link href="/mi-cuenta/alertas" onClick={() => setOpen(false)}>
                    Ver mis alertas
                  </Link>
                </Button>
                <Button block onClick={() => setOpen(false)}>
                  Seguir buscando
                </Button>
              </div>
            ) : (
              <form
                className="flex flex-col gap-4"
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!criteria && !localitySlug) {
                    setResult({ kind: "error", message: "Elegí una localidad." });
                    return;
                  }
                  confirm({ frequency, locality: criteria ? undefined : localitySlug });
                }}
              >
                {criteria ? null : (
                  <div className="flex flex-col gap-1">
                    <label htmlFor={`${id}-locality`} className="type-body font-medium text-text">
                      Localidad
                    </label>
                    <select
                      id={`${id}-locality`}
                      value={localitySlug}
                      onChange={(event) => setLocalitySlug(event.target.value)}
                      className="h-12 w-full rounded-lg border border-border-strong bg-surface px-3 text-base text-text outline-none focus-visible:border-primary focus-visible:bg-card focus-visible:ring-4 focus-visible:ring-primary/15"
                    >
                      <option value="">Elegí una localidad</option>
                      {localities.map((option) => (
                        <option key={`${option.provinceSlug}/${option.slug}`} value={option.slug}>
                          {option.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {words.length ? (
                  <div className="rounded-xl border border-border p-4" data-testid="alert-criteria">
                    <p className="type-small text-text-muted">Tu alerta</p>
                    <p className="type-body font-medium text-text">{words.join(" · ")}</p>
                  </div>
                ) : null}
                {ignoredFilters ? (
                  <p className="type-small text-text-muted">
                    Las alertas avisan por zona, tipo, precio máximo, ambientes y mascotas. El resto
                    de los filtros no se guarda.
                  </p>
                ) : null}
                <fieldset className="flex flex-col gap-1">
                  <legend className="mb-2 type-body font-medium text-text">¿Cada cuánto?</legend>
                  <RadioGroup
                    value={frequency}
                    onValueChange={(value) => {
                      if (isFrequency(value)) setFrequency(value);
                    }}
                    aria-label="Frecuencia de la alerta"
                  >
                    {(["instant", "daily"] as const).map((value) => (
                      <label
                        key={value}
                        htmlFor={`${id}-${value}`}
                        className="flex min-h-11 cursor-pointer items-center gap-3 text-text"
                      >
                        <RadioGroupItem id={`${id}-${value}`} value={value} />
                        {ALERT_FREQUENCY_LABELS[value]}
                      </label>
                    ))}
                  </RadioGroup>
                </fieldset>
                {result.kind === "error" ? (
                  <p role="alert" className="type-small text-danger">
                    {result.message}
                  </p>
                ) : null}
                <Button type="submit" block disabled={result.kind === "sending"}>
                  {result.kind === "sending" ? "Activando alerta…" : "Activar alerta gratis"}
                </Button>
              </form>
            )}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}

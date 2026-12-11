"use client";

import { Clock, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { startCheckoutAction, type CheckoutActionResult } from "@/app/publicar/actions";
import { BeforePaying } from "@/components/payments/before-paying";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { HighlightBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import {
  buildPlanCards,
  launchDiscountPercent,
  launchLabel,
  type PlanOffer,
} from "@/modules/payments/price-math";
import { PlanCard } from "./plan-card";

export type CheckoutFounder =
  { state: "eligible"; available: number } | { state: "reserved_by_others" } | { state: "none" };

/**
 * P-30: elegir plan, aceptar la declaración jurada y pagar. El botón no se habilita sin la casilla.
 * La pantalla solo pide el link de pago: nada se activa hasta que Mercado Pago confirma el pago.
 */
export function PlanCheckout({
  plans,
  founder: initialFounder,
  declarationText,
  localityName,
}: {
  plans: readonly PlanOffer[];
  founder: CheckoutFounder;
  declarationText: string;
  localityName: string;
}) {
  const router = useRouter();
  const groupName = useId();
  const declarationId = useId();
  const [founder, setFounder] = useState(initialFounder);
  const defaultPlan = plans.find((plan) => plan.isMostPopular) ?? plans[0];
  const [planId, setPlanId] = useState(defaultPlan?.planId ?? "");
  const [accepted, setAccepted] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isFounder = founder.state === "eligible";
  const cards = buildPlanCards(plans, isFounder);
  const selected = cards.find((card) => card.planId === planId);

  async function pay() {
    if (!selected || !accepted) return;
    setPending(true);
    setError(null);
    let result: CheckoutActionResult | undefined;
    try {
      result = await startCheckoutAction({ planId, accepted: true, expectFounder: isFounder });
    } catch (caught) {
      // La redirección de Next.js llega como una excepción especial: hay que dejarla pasar.
      if (caught && typeof caught === "object" && "digest" in caught) throw caught;
      setError("Sin conexión. No se cobró nada: probá de nuevo cuando vuelva la conexión.");
      setPending(false);
      return;
    }
    if (result.ok) {
      window.location.assign(result.checkoutUrl);
      return;
    }
    if (result.reason === "founder_unavailable") setFounder({ state: "reserved_by_others" });
    if (result.reason === "no_prices") router.refresh();
    setError(result.message);
    setPending(false);
  }

  return (
    <div className="flex flex-col gap-6 pb-36">
      {founder.state === "eligible" ? (
        <div className="flex flex-col gap-2 rounded-xl border border-highlight bg-highlight-tint p-4">
          <HighlightBadge label={launchLabel(launchDiscountPercent(plans))} />
          <p className="text-text">
            Sos de los primeros en {localityName}: pagás con descuento.{" "}
            <span className="font-semibold tabular-nums" data-testid="founder-left">
              {founder.available === 1 ? "Queda 1 lugar." : `Quedan ${founder.available} lugares.`}
            </span>
          </p>
        </div>
      ) : null}
      {founder.state === "reserved_by_others" ? (
        <Alert variant="warning" data-testid="founder-reserved">
          <Clock aria-hidden />
          <AlertTitle>Los últimos lugares con descuento están reservados</AlertTitle>
          <AlertDescription>
            Otras personas están pagando ahora. Si no completan el pago, se liberan en minutos.
            Podés pagar el precio de lista o esperar y volver a fijarte.
          </AlertDescription>
          <div className="col-start-2 pt-2">
            <Button variant="secondary" size="md" onClick={() => router.refresh()}>
              Volver a fijarme
            </Button>
          </div>
        </Alert>
      ) : null}

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 type-h2 text-text">Elegí tu plan</legend>
        {cards.map((card) => (
          <PlanCard
            key={card.planId}
            plan={card}
            name={groupName}
            checked={card.planId === planId}
            onSelect={setPlanId}
          />
        ))}
      </fieldset>

      <section aria-labelledby={`${declarationId}-title`} className="flex flex-col gap-3">
        <h2 id={`${declarationId}-title`} className="type-h3 text-text">
          Declaración jurada
        </h2>
        <label
          htmlFor={declarationId}
          className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-surface p-4"
        >
          <input
            id={declarationId}
            type="checkbox"
            checked={accepted}
            onChange={(event) => setAccepted(event.target.checked)}
            className="mt-0.5 size-5 shrink-0 accent-primary"
          />
          <span className="flex flex-col gap-2 type-small text-text">
            <span className="whitespace-pre-line">{declarationText}</span>
            <span className="font-semibold">Leí la declaración y la acepto.</span>
          </span>
        </label>
        <p className="type-caption font-normal text-text-muted">
          Guardamos la fecha y hora en que la aceptás, la versión del texto, tu nombre, apellido y
          DNI y datos técnicos de la sesión.
        </p>
      </section>

      <BeforePaying />

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-soft backdrop-blur">
        <div className="mx-auto flex w-full max-w-form flex-col gap-2">
          {error ? (
            <p role="alert" className="type-small text-danger">
              {error}
            </p>
          ) : null}
          {selected ? (
            <div className="flex items-baseline justify-between gap-3" data-testid="checkout-total">
              <span className="text-text">Total · {selected.durationDays} días</span>
              <span className="text-xl font-bold text-text tabular-nums">
                {formatMoney(selected.amount)}
              </span>
            </div>
          ) : null}
          <Button block onClick={pay} disabled={!accepted || !selected || pending}>
            <Lock aria-hidden />
            {pending ? "Yendo a Mercado Pago…" : "Pagar con Mercado Pago"}
          </Button>
          {!accepted ? (
            <p className="text-center type-small text-text-muted">
              Tildá la declaración jurada para pagar.
            </p>
          ) : (
            <p className="text-center type-small text-text-muted">
              Precio final en pesos. Pagás con tarjeta o dinero en cuenta.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

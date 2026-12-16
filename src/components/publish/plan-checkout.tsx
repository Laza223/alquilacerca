"use client";

import { Check, Gift, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useId, useState } from "react";
import {
  claimGiftAction,
  startCheckoutAction,
  type CheckoutActionResult,
  type GiftActionResult,
} from "@/app/publicar/actions";
import { BeforePaying } from "@/components/payments/before-paying";
import { useResetOnRestore } from "@/components/use-reset-on-restore";
import { HighlightBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { actionErrorMessage } from "@/lib/action-errors";
import { formatMoney } from "@/lib/money";
import { buildPlanCards, type PlanOffer } from "@/modules/payments/price-math";
import { PlanCard } from "./plan-card";

/**
 * P-30: publicar gratis (regalo de estreno) o elegir plan y pagar. El botón no se habilita sin la
 * casilla de la declaración. Al pagar, la pantalla solo pide el link: nada se activa hasta que
 * Mercado Pago confirma el pago.
 */
export function PlanCheckout({
  plans,
  gift: initialGift,
  declarationText,
  localityName,
}: {
  plans: readonly PlanOffer[];
  gift: { offer: PlanOffer; available: number } | null;
  declarationText: string;
  localityName: string;
}) {
  const router = useRouter();
  const groupName = useId();
  const declarationId = useId();
  /** El regalo se agotó entre que se mostró y se tocó el botón. */
  const [giftGone, setGiftGone] = useState(false);
  const gift = giftGone ? null : initialGift;
  const defaultPlan = plans.find((plan) => plan.isMostPopular) ?? plans[0];
  const [planId, setPlanId] = useState(defaultPlan?.planId ?? "");
  const [accepted, setAccepted] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = useCallback(() => setPending(false), []);
  useResetOnRestore(reset);

  const cards = buildPlanCards(plans);
  const selected = cards.find((card) => card.planId === planId);

  async function claim() {
    if (!accepted) return;
    setPending(true);
    setError(null);
    let result: GiftActionResult | undefined;
    try {
      result = await claimGiftAction({ accepted: true });
    } catch (caught) {
      setError(actionErrorMessage(caught));
      setPending(false);
      return;
    }
    if (result.reason === "gift_unavailable") {
      setGiftGone(true);
      router.refresh();
    }
    setError(result.message);
    setPending(false);
  }

  async function pay() {
    if (!selected || !accepted) return;
    setPending(true);
    setError(null);
    let result: CheckoutActionResult | undefined;
    try {
      result = await startCheckoutAction({ planId, accepted: true });
    } catch (caught) {
      setError(`${actionErrorMessage(caught)} No se cobró nada.`);
      setPending(false);
      return;
    }
    if (result.ok) {
      window.location.assign(result.checkoutUrl);
      return;
    }
    if (result.reason === "no_prices") router.refresh();
    setError(result.message);
    setPending(false);
  }

  return (
    <div className="flex flex-col gap-6 pb-36">
      {gift ? (
        <section
          aria-label="Regalo de estreno"
          className="flex flex-col gap-3 rounded-xl border border-primary bg-card p-4 shadow-card ring-1 ring-primary"
          data-testid="gift-offer"
        >
          <HighlightBadge label="Regalo de estreno" />
          <p className="text-text">
            Sos de los primeros en {localityName}: publicás gratis.{" "}
            <span className="font-semibold tabular-nums" data-testid="founder-left">
              {gift.available === 1 ? "Queda 1 lugar." : `Quedan ${gift.available} lugares.`}
            </span>
          </p>
          <div className="flex flex-col gap-0.5">
            <span className="type-h3 text-text">{gift.offer.durationDays} días</span>
            <span className="type-small text-text-muted tabular-nums line-through">
              <span className="sr-only">Precio de lista: </span>
              {formatMoney(gift.offer.listPrice)}
            </span>
            <span className="type-price text-text">Gratis</span>
          </div>
          <ul className="flex flex-col gap-1 type-small text-text">
            <li className="flex items-center gap-2">
              <Check className="size-4 shrink-0 text-text-muted" aria-hidden />
              Publicado {gift.offer.durationDays} días
            </li>
            {gift.offer.includedFeaturedDays ? (
              <li className="flex items-center gap-2">
                <Check className="size-4 shrink-0 text-text-muted" aria-hidden />
                {gift.offer.includedFeaturedDays} días destacado
              </li>
            ) : null}
          </ul>
        </section>
      ) : (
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
      )}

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
            // Sin esto el navegador la vuelve a marcar al volver atrás y el botón no se entera.
            autoComplete="off"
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

      {gift ? null : <BeforePaying />}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-soft backdrop-blur">
        <div className="mx-auto flex w-full max-w-form flex-col gap-2">
          {error ? (
            <p role="alert" className="type-small text-danger">
              {error}
            </p>
          ) : null}
          {!gift && selected ? (
            <div className="flex items-baseline justify-between gap-3" data-testid="checkout-total">
              <span className="text-text">Total · {selected.durationDays} días</span>
              <span className="text-xl font-bold text-text tabular-nums">
                {formatMoney(selected.amount)}
              </span>
            </div>
          ) : null}
          {gift ? (
            <Button block onClick={claim} disabled={!accepted || pending}>
              <Gift aria-hidden />
              {pending ? "Publicando…" : "Publicar gratis"}
            </Button>
          ) : (
            <Button block onClick={pay} disabled={!accepted || !selected || pending}>
              <Lock aria-hidden />
              {pending ? "Yendo a Mercado Pago…" : "Pagar con Mercado Pago"}
            </Button>
          )}
          {!accepted ? (
            <p className="text-center type-small text-text-muted">
              Tildá la declaración jurada para {gift ? "publicar" : "pagar"}.
            </p>
          ) : (
            <p className="text-center type-small text-text-muted">
              {gift
                ? "No te pedimos tarjeta ni datos de pago."
                : "Precio final en pesos. Pagás con tarjeta o dinero en cuenta."}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

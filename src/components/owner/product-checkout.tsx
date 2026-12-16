"use client";

import { Lock } from "lucide-react";
import { useCallback, useId, useState } from "react";
import { cn } from "cn";
import { startPanelCheckoutAction } from "@/app/mi-cuenta/avisos/actions";
import { BeforePaying } from "@/components/payments/before-paying";
import { useResetOnRestore } from "@/components/use-reset-on-restore";
import { PlanCard } from "@/components/publish/plan-card";
import { Button } from "@/components/ui/button";
import { actionErrorMessage } from "@/lib/action-errors";
import { formatMoney } from "@/lib/money";
import type { PlanCardData } from "@/modules/payments/price-math";

export type RenewalChoice = PlanCardData & { newExpiresOn: string };
export type FeaturedChoice = {
  packId: string;
  days: number;
  price: number;
  featuredUntilOn: string;
};

type Props =
  | { kind: "renewal"; listingId: string; options: RenewalChoice[] }
  | { kind: "featured"; listingId: string; options: FeaturedChoice[] };

const optionId = (props: Props, index: number) =>
  props.kind === "renewal" ? props.options[index]?.planId : props.options[index]?.packId;

/**
 * P-52 y P-53: elegir y pagar. La fecha que se muestra sale de las mismas funciones que aplica el
 * pago. Nada cambia hasta que Mercado Pago confirma (regla 2).
 */
export function ProductCheckout(props: Props) {
  const groupName = useId();
  const [selected, setSelected] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reset = useCallback(() => setPending(false), []);
  useResetOnRestore(reset);
  const id = optionId(props, selected);
  const amount =
    props.kind === "renewal" ? props.options[selected]?.amount : props.options[selected]?.price;

  async function pay() {
    if (!id) return;
    setPending(true);
    setError(null);
    const input =
      props.kind === "renewal"
        ? { kind: "renewal", listingId: props.listingId, planId: id }
        : { kind: "featured", listingId: props.listingId, packId: id };
    const result = await startPanelCheckoutAction(input).catch((caught) => ({
      ok: false as const,
      message: `${actionErrorMessage(caught)} No se cobró nada.`,
    }));
    if (result.ok) {
      window.location.assign(result.checkoutUrl);
      return;
    }
    setError(result.message);
    setPending(false);
  }

  return (
    <div className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 type-h2 text-text">
          {props.kind === "renewal" ? "Elegí cuánto sumar" : "Elegí cuántos días"}
        </legend>
        {props.kind === "renewal"
          ? props.options.map((option, index) => (
              <div key={option.planId} className="flex flex-col gap-1.5">
                <PlanCard
                  plan={option}
                  name={groupName}
                  checked={index === selected}
                  onSelect={() => setSelected(index)}
                />
                <p className="px-1 type-small text-text-muted" data-testid="renewal-date">
                  Queda publicado hasta el {option.newExpiresOn}.
                </p>
              </div>
            ))
          : props.options.map((option, index) => (
              <label
                key={option.packId}
                data-testid={`pack-${option.days}`}
                className={cn(
                  "flex cursor-pointer items-center justify-between gap-3 rounded-xl border bg-bg p-4",
                  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary",
                  index === selected ? "border-primary ring-1 ring-primary" : "border-border",
                )}
              >
                <input
                  type="radio"
                  name={groupName}
                  className="sr-only"
                  checked={index === selected}
                  onChange={() => setSelected(index)}
                />
                <span className="flex flex-col gap-0.5">
                  <span className="font-medium text-text">{option.days} días destacado</span>
                  <span className="type-small text-text-muted">
                    Hasta el {option.featuredUntilOn}
                  </span>
                </span>
                <span className="text-lg font-bold text-text tabular-nums">
                  {formatMoney(option.price)}
                </span>
              </label>
            ))}
      </fieldset>

      <BeforePaying />

      {/* Fija abajo mientras se elige, pero dentro del contenido: al final de la página deja ver el pie. */}
      <div className="sticky bottom-0 z-30 -mx-4 border-t border-border bg-bg/95 px-4 py-3 shadow-soft backdrop-blur">
        <div className="mx-auto flex w-full max-w-form flex-col gap-2">
          {error ? (
            <p role="alert" className="type-small text-danger">
              {error}
            </p>
          ) : null}
          {amount !== undefined ? (
            <div className="flex items-baseline justify-between gap-3" data-testid="checkout-total">
              <span className="text-text">Total</span>
              <span className="text-xl font-bold text-text tabular-nums">
                {formatMoney(amount)}
              </span>
            </div>
          ) : null}
          <Button block onClick={pay} disabled={!id || pending}>
            <Lock aria-hidden />
            {pending ? "Yendo a Mercado Pago…" : "Pagar con Mercado Pago"}
          </Button>
          <p className="text-center type-small text-text-muted">
            Precio final en pesos. Pagás con tarjeta o dinero en cuenta.
          </p>
        </div>
      </div>
    </div>
  );
}

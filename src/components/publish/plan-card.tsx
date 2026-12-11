import { Check } from "lucide-react";
import { cn } from "cn";
import { HighlightBadge } from "@/components/ui/badge";
import { formatMoney } from "@/lib/money";
import type { PlanCardData } from "@/modules/payments/price-math";

function featuredText(days: number | null): string | null {
  if (days === null) return "Destacado toda la vigencia";
  if (days === 0) return null;
  return days === 1 ? "1 día destacado" : `${days} días destacado`;
}

/**
 * Tarjeta de plan (DESIGN.md): duración, precio total, precio por mes, ahorro y lo que incluye.
 * Es un radio: toda la tarjeta se toca para elegirla.
 */
export function PlanCard({
  plan,
  name,
  checked,
  onSelect,
}: {
  plan: PlanCardData;
  name: string;
  checked: boolean;
  onSelect: (planId: string) => void;
}) {
  const featured = featuredText(plan.includedFeaturedDays);
  return (
    <label
      className={cn(
        "relative flex cursor-pointer flex-col gap-3 rounded-xl border bg-card p-4 shadow-card transition-[border-color,box-shadow,transform] duration-150 active:scale-[0.99]",
        "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary",
        checked ? "border-primary ring-1 ring-primary" : "border-border hover:border-border-strong",
      )}
      data-testid={`plan-${plan.durationDays}`}
    >
      <input
        type="radio"
        name={name}
        value={plan.planId}
        checked={checked}
        onChange={() => onSelect(plan.planId)}
        className="sr-only"
      />
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="type-h3 text-text">{plan.durationDays} días</span>
          {plan.isMostPopular ? <HighlightBadge label="Más elegido" /> : null}
        </div>
        <span
          aria-hidden
          className={cn(
            "mt-1 inline-flex size-6 shrink-0 items-center justify-center rounded-full border-2",
            checked ? "border-primary bg-primary text-white" : "border-border",
          )}
        >
          {checked ? <Check className="size-4" /> : null}
        </span>
      </div>
      <div className="flex flex-col gap-0.5">
        {plan.listPrice !== null ? (
          <span className="type-small text-text-muted tabular-nums line-through">
            <span className="sr-only">Precio de lista: </span>
            {formatMoney(plan.listPrice)}
          </span>
        ) : null}
        <span className="type-price text-text">{formatMoney(plan.amount)}</span>
        <span className="type-small text-text-muted tabular-nums">
          {formatMoney(plan.monthly)} por mes · pago único
        </span>
      </div>
      <ul className="flex flex-col gap-1 type-small text-text">
        <li className="flex items-center gap-2">
          <Check className="size-4 shrink-0 text-text-muted" aria-hidden />
          Publicado {plan.durationDays} días
        </li>
        {featured ? (
          <li className="flex items-center gap-2">
            <Check className="size-4 shrink-0 text-text-muted" aria-hidden />
            {featured}
          </li>
        ) : null}
        {plan.savings > 0 ? (
          <li className="flex items-center gap-2 font-medium text-success tabular-nums">
            <Check className="size-4 shrink-0" aria-hidden />
            Ahorrás {formatMoney(plan.savings)}
          </li>
        ) : null}
      </ul>
    </label>
  );
}
